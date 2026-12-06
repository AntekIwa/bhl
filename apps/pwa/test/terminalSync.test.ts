import { describe, expect, it } from "vitest";
import { shouldAutoSync, type AutoSyncConditions } from "../src/lib/terminalSync";

const ready: AutoSyncConditions = {
  activated: true,
  online: true,
  idle: true,
  unsyncedReceipts: 2,
  pendingFlowEdges: 0,
};

describe("lib/terminalSync.ts — automatyczna synchronizacja", () => {
  it("wysyła, gdy aktywny terminal jest online, bezczynny i ma niewysłane dane", () => {
    expect(shouldAutoSync(ready)).toBe(true);
    expect(shouldAutoSync({ ...ready, unsyncedReceipts: 0, pendingFlowEdges: 1 })).toBe(true);
  });

  it("nie wysyła bez sieci, bez aktywacji ani w trakcie transakcji", () => {
    expect(shouldAutoSync({ ...ready, online: false })).toBe(false);
    expect(shouldAutoSync({ ...ready, activated: false })).toBe(false);
    expect(shouldAutoSync({ ...ready, idle: false })).toBe(false);
  });

  it("nie wysyła, gdy nie ma czego wysłać", () => {
    expect(shouldAutoSync({ ...ready, unsyncedReceipts: 0, pendingFlowEdges: 0 })).toBe(false);
  });
});
