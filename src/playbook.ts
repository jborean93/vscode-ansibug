import * as fs from "fs";
import * as path from "path";
import { parse } from "yaml";

const PLAY_KEYS = ["hosts", "import_playbook", "ansible.builtin.import_playbook"];

/**
 * Checks if the YAML text looks like a playbook rather than a task or vars
 * file. The first play must start with name, hosts or import_playbook and
 * contain hosts or import_playbook.
 * @param text - The YAML document text.
 * @returns Whether the text is a playbook.
 */
export function isPlaybook(text: string): boolean {
    let data;
    try {
        // Silent so unknown tags like !vault don't log warnings.
        data = parse(text, { logLevel: "silent" });
    } catch {
        return false;
    }
    const play = Array.isArray(data) ? data[0] : undefined;
    if (!play || typeof play !== "object" || Array.isArray(play)) {
        return false;
    }
    const keys = Object.keys(play);
    return ["name", ...PLAY_KEYS].includes(keys[0]) && keys.some((k) => PLAY_KEYS.includes(k));
}

// shortcut: quotes only, no backslash escapes, upgrade if users need them.
const ARG = /(?:[^\s'"]+|'[^']*'|"[^"]*")+/g;

/**
 * Splits a command line string into arguments, single and double quotes
 * group text with spaces like a shell.
 * @param value - The command line string.
 * @returns The split arguments.
 */
export function splitArgs(value: string): string[] {
    if (/['"]/.test(value.replace(ARG, ""))) {
        throw new Error("Unterminated quote in arguments");
    }
    return (value.match(ARG) ?? []).map((a) => a.replace(/'([^']*)'|"([^"]*)"/g, "$1$2"));
}

/** How findPlaybookCwd picks the working directory. */
export type DebugPlaybookCwd = "nearestAnsibleCfg" | "outermostAnsibleCfg" | "workspaceFolder" | "playbookFolder";

/**
 * Finds the working directory to run a playbook from. The ansible.cfg modes
 * use the directory of an ansible.cfg between the playbook and the workspace
 * folder, so Ansible loads it, falling back to the workspace folder. The
 * playbook directory is used if the playbook is not in a workspace folder.
 * @param playbook - The playbook path.
 * @param folder - The workspace folder containing the playbook.
 * @param mode - Use the ansible.cfg closest to the playbook or the workspace
 * folder, or always the workspace folder or playbook directory.
 * @returns The working directory.
 */
export function findPlaybookCwd(playbook: string, folder: string | undefined, mode: DebugPlaybookCwd): string {
    const dir = path.dirname(path.resolve(playbook));
    if (!folder || mode === "playbookFolder") {
        return dir;
    }
    const root = path.resolve(folder);
    const rel = path.relative(root, dir);
    if (mode === "workspaceFolder" || rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
        return root;
    }

    // Workspace folder first, down to the playbook directory.
    const parts = rel ? rel.split(path.sep) : [];
    const dirs = [root, ...parts.map((_, i) => path.join(root, ...parts.slice(0, i + 1)))];
    if (mode === "nearestAnsibleCfg") {
        dirs.reverse();
    }
    return dirs.find((d) => fs.statSync(path.join(d, "ansible.cfg"), { throwIfNoEntry: false })?.isFile()) ?? root;
}
