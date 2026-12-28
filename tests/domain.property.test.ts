import { expect, it } from "vitest";
import * as fc from "fast-check";
import { applyCommand } from "../src/domain/booking.js";
import { Conflict } from "../src/domain/contract.js";
import { initialBoard } from "../src/domain/seed.js";

it("keeps claims unique and time windows valid across generated command sequences", async () => {
  const slot = fc.constantFrom(...initialBoard().slots.map((s) => s.id));
  const action = fc.oneof(
    fc.record({
      actor: fc.constantFrom("A", "B"),
      input: fc.record({
        kind: fc.constantFrom("book", "queue", "cancel", "checkin"),
        slot,
      }),
    }),
    fc.record({
      actor: fc.constant("warden"),
      input: fc.record({
        kind: fc.constant("close"),
        slot,
        reason: fc.constant("Maintenance"),
      }),
    }),
    fc.constant({ actor: "warden", input: { kind: "advance" } } as const),
  );
  await fc.assert(
    fc.property(
      fc.array(action, { minLength: 10, maxLength: 40 }),
      (actions) => {
        let board = initialBoard();
        for (const { actor, input } of actions) {
          try {
            board = applyCommand(board, actor, input);
          } catch (error) {
            expect(error).toBeInstanceOf(Conflict);
          }
          const claims = board.slots.flatMap((s) =>
            s.holder === null ? [] : [s.holder, ...s.queue],
          );
          expect(new Set(claims).size).toBe(claims.length);
          for (const s of board.slots) {
            if (s.closed !== null || board.minute >= s.end)
              expect(s.holder).toBeNull();
            if (s.holder === null) expect(s.queue).toHaveLength(0);
            expect(s.deadline !== null).toBe(s.holder !== null && !s.checkedIn);
            if (s.deadline !== null)
              expect(s.deadline > board.minute && s.deadline <= s.end).toBe(
                true,
              );
          }
        }
      },
    ),
  );
});
