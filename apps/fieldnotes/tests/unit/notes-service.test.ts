import { expect, test, vi } from "vitest";
import { createNotesService } from "../../server/notes/service.ts";

vi.mock("server-only", () => ({}));

test("refused workspace access never permits a Notes read or write", async () => {
  const failure = new Error("workspace access refused");
  const notesRepo = { list: vi.fn(), create: vi.fn(), update: vi.fn() };
  const requireWorkspacePermission = vi.fn().mockRejectedValue(failure);
  const notes = createNotesService({ workspaceAccess: { requireWorkspacePermission }, notesRepo, now: () => new Date() });
  const input = { workspaceId: "foreign", title: "A title", body: "Body" };

  await expect(notes.list(input)).rejects.toBe(failure);
  await expect(notes.create(input)).rejects.toBe(failure);
  await expect(notes.update({ ...input, id: "note", revision: 1 })).rejects.toBe(failure);
  expect(requireWorkspacePermission).toHaveBeenCalledWith({ workspaceId: "foreign", permission: "access_dashboard" });
  expect(notesRepo.list).not.toHaveBeenCalled();
  expect(notesRepo.create).not.toHaveBeenCalled();
  expect(notesRepo.update).not.toHaveBeenCalled();
});
