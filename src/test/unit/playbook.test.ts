import * as assert from "assert";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

import { findPlaybookCwd, isPlaybook, splitArgs } from "../../playbook";

suite("isPlaybook", () => {
    test("play with hosts", () => {
        assert.ok(isPlaybook("---\n- name: play\n  hosts: all\n  tasks: []\n"));
        assert.ok(isPlaybook("- hosts: localhost\n"));
    });

    test("import_playbook", () => {
        assert.ok(isPlaybook("- import_playbook: other.yml\n"));
        assert.ok(isPlaybook("- ansible.builtin.import_playbook: other.yml\n"));
    });

    test("leading comments and document start", () => {
        assert.ok(isPlaybook("# comment\n\n---\n- name: play # x\n  vars:\n    a: 1\n  hosts: all\n"));
        assert.ok(isPlaybook("-   name: play\r\n    hosts: all\r\n"));
        assert.ok(isPlaybook("- {hosts: all}\n"));
        assert.ok(isPlaybook("- hosts: all\n  vars:\n    a: !vault |\n      abc\n"));
    });

    test("not a play", () => {
        assert.ok(!isPlaybook("- test: abc\n  hosts: localhost\n"));
        assert.ok(!isPlaybook("- name: task\n  block:\n    - hosts: x\n"));
        assert.ok(!isPlaybook("- name: task\n  debug:\n- name: other\n  hosts: all\n"));
        assert.ok(!isPlaybook(""));
        assert.ok(!isPlaybook("- hosts\n"));
        assert.ok(!isPlaybook("- a: [\n"));
    });

    test("task and vars files", () => {
        assert.ok(!isPlaybook("- name: task\n  ansible.builtin.debug:\n    msg: hosts\n"));
        assert.ok(!isPlaybook("hosts: value\nother: 1\n"));
    });
});

suite("splitArgs", () => {
    test("whitespace", () => {
        assert.deepStrictEqual(splitArgs("  -i inv   --check\t-v "), ["-i", "inv", "--check", "-v"]);
        assert.deepStrictEqual(splitArgs(""), []);
    });

    test("quotes", () => {
        assert.deepStrictEqual(
            splitArgs(`-e '{"a": "b c"}' -e "x=y z" --tags=''`),
            ["-e", '{"a": "b c"}', "-e", "x=y z", "--tags="]);
        assert.deepStrictEqual(splitArgs(`a"b c"d ''`), ["ab cd", ""]);
    });

    test("unterminated quote", () => {
        assert.throws(() => splitArgs(`-e "a`), /Unterminated quote/);
    });
});

suite("findPlaybookCwd", () => {
    let root: string;
    let playbook: string;

    setup(() => {
        root = fs.mkdtempSync(path.join(os.tmpdir(), "ansibug-cwd-"));
        fs.mkdirSync(path.join(root, "a", "b"), { recursive: true });
        playbook = path.join(root, "a", "b", "site.yml");
    });

    teardown(() => {
        fs.rmSync(root, { recursive: true, force: true });
    });

    const cfg = (...dirs: string[]) => fs.writeFileSync(path.join(root, ...dirs, "ansible.cfg"), "");

    test("no ansible.cfg uses the workspace folder", () => {
        assert.strictEqual(findPlaybookCwd(playbook, root, "nearestAnsibleCfg"), root);
        assert.strictEqual(findPlaybookCwd(playbook, root, "outermostAnsibleCfg"), root);
    });

    test("single ansible.cfg", () => {
        cfg("a");
        assert.strictEqual(findPlaybookCwd(playbook, root, "nearestAnsibleCfg"), path.join(root, "a"));
        assert.strictEqual(findPlaybookCwd(playbook, root, "outermostAnsibleCfg"), path.join(root, "a"));
    });

    test("multiple ansible.cfg uses the search order", () => {
        cfg();
        cfg("a", "b");
        assert.strictEqual(findPlaybookCwd(playbook, root, "nearestAnsibleCfg"), path.join(root, "a", "b"));
        assert.strictEqual(findPlaybookCwd(playbook, root, "outermostAnsibleCfg"), root);
    });

    test("workspaceFolder and playbookFolder ignore ansible.cfg", () => {
        cfg("a");
        assert.strictEqual(findPlaybookCwd(playbook, root, "workspaceFolder"), root);
        assert.strictEqual(findPlaybookCwd(playbook, root, "playbookFolder"), path.join(root, "a", "b"));
        assert.strictEqual(findPlaybookCwd(playbook, undefined, "workspaceFolder"), path.join(root, "a", "b"));
        assert.strictEqual(findPlaybookCwd(playbook, path.join(root, "c"), "playbookFolder"), path.join(root, "a", "b"));
    });

    test("ansible.cfg directory is ignored", () => {
        fs.mkdirSync(path.join(root, "a", "ansible.cfg"));
        assert.strictEqual(findPlaybookCwd(playbook, root, "nearestAnsibleCfg"), root);
    });

    test("playbook in the workspace folder", () => {
        assert.strictEqual(findPlaybookCwd(path.join(root, "site.yml"), root, "nearestAnsibleCfg"), root);
    });

    test("no workspace folder uses the playbook directory", () => {
        assert.strictEqual(findPlaybookCwd(playbook, undefined, "nearestAnsibleCfg"), path.join(root, "a", "b"));
    });

    test("playbook outside the workspace folder", () => {
        cfg("a", "b");
        const folder = path.join(root, "a", "c");
        assert.strictEqual(findPlaybookCwd(playbook, folder, "nearestAnsibleCfg"), folder);
    });

    test("ansible.cfg above the workspace folder is ignored", () => {
        cfg();
        const folder = path.join(root, "a");
        assert.strictEqual(findPlaybookCwd(playbook, folder, "outermostAnsibleCfg"), folder);
    });
});
