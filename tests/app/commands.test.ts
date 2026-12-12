// Licensed under the GNU General Public License v2 or later. See LICENSE.
import test from "node:test";
import assert from "node:assert/strict";
import { commandHelp, generalHelp, helpAlias, invalidUsage } from "forge-shell/app/command-help";
import { catalog } from "../../source/app/commands";
import { rowLabel } from "forge-shell/app/console-rows";

const findCommand = (name: string) => catalog.commands.find(command => command.name === name);

test("each example is accepted by its command's argument pattern", () => {
  for (const command of catalog.commands) if (command.example) {
    const [verb, ...rest] = command.example.split(" ");
    assert.equal(verb, command.name);
    assert.ok(command.args.test(rest.join(" ")), command.example);
  }
});

test("the welcome overview lists only welcome commands, and the full one LabForge's groups too", () => {
  const overview = generalHelp(true, catalog);
  assert.deepEqual(overview.groups?.map(group => group.title), ["File", "View", "Editor", "Help", "Console"]);
  const listed = overview.groups!.flatMap(group => group.items.map(item => rowLabel(item)));
  assert.ok(!listed.includes("save") && !listed.includes("build") && !listed.includes("pdf"));
  assert.deepEqual(generalHelp(false, catalog).groups?.map(group => group.title), ["File", "Edit", "View", "Editor", "Document", "Help", "Plots and tables", "Console"]);
});

test("details, usage errors and aliases use the catalogue", () => {
  assert.deepEqual(commandHelp("build", true, catalog).lines, ["Open a report project first."]);
  const usage = invalidUsage(findCommand("panel")!).lines!;
  assert.equal(usage[0], "Invalid arguments. Usage:");
  assert.equal(helpAlias("files -h"), "help files");
  assert.equal(helpAlias("--help"), "help");
});

test("the shell's editor command takes the shared options, and LabForge's own are commands of their own", () => {
  assert.ok(findCommand("editor")!.args.test("view wrap off") && findCommand("editor")!.args.test("indent size 2"));
  for (const name of ["wrap", "minimap", "trimsave", "tabsize", "brackets", "caret", "highlight"]) assert.equal(findCommand(name), undefined, name);
  assert.ok(findCommand("mathpreview")!.args.test("on") && !findCommand("mathpreview")!.args.test("maybe"));
  assert.ok(findCommand("commandlanguage")!.args.test("off"));
  assert.ok(catalog.availableOnWelcome.has("mathpreview") && catalog.availableOnWelcome.has("hidden"));
});

test("helper opens the Writing helper with or without a report", () => {
  assert.ok(catalog.availableOnWelcome.has("helper") && findCommand("helper")!.args.test("") && !findCommand("helper")!.args.test("x"));
});

test("tabs works without a report, tab and the document commands need one", () => {
  assert.ok(catalog.availableOnWelcome.has("tabs") && !catalog.availableOnWelcome.has("tab") && !catalog.availableOnWelcome.has("undo"));
  assert.ok(findCommand("tab")!.args.test("2") && !findCommand("tab")!.args.test(""));
  assert.ok(findCommand("relabel")!.args.test("fig:a fig:b"));
  assert.ok(findCommand("plot")!.args.test("add function x^2 0:5") && findCommand("plot")!.args.test("add data results.xlsx A1:B9"));
});

test("the shell's shared commands are used, with no LabForge duplicates", () => {
  for (const name of ["new", "open", "recent", "save", "close", "zoom", "terminal", "version", "changes", "about", "licenses", "shortcuts", "health"]) assert.ok(findCommand(name), name);
  assert.ok(!findCommand("fit"), "LabForge has no Fit");
  assert.ok(!findCommand("label"), "label is a shared workspace verb; LabForge renames labels with relabel");
  assert.equal(new Set(catalog.commands.map(command => command.name)).size, catalog.commands.length);
});
