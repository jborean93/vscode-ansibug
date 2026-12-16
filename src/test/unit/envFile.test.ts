import * as assert from "assert";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

import { parseDotEnv, parseJsonEnv, readEnvFile } from "../../envFile";

suite("parseDotEnv", () => {
    test("basic lines", () => {
        assert.deepStrictEqual(
            parseDotEnv("# comment\n\nFOO=bar\r\n  export BAR = baz  \nEMPTY=\nA.B-C=1\n", {}),
            { FOO: "bar", BAR: "baz", EMPTY: "", "A.B-C": "1" });
    });

    test("later keys override earlier keys", () => {
        assert.deepStrictEqual(parseDotEnv("A=1\nA=2\n", {}), { A: "2" });
    });

    test("unquoted values", () => {
        assert.deepStrictEqual(
            parseDotEnv("A=a b # comment\nB=a#b\nC=C:\\path\\dir\n", {}),
            { A: "a b", B: "a#b", C: "C:\\path\\dir" });
    });

    test("single quotes are literal", () => {
        assert.deepStrictEqual(
            parseDotEnv("A=' a ${HOME} \\n \" '  # comment\n", { HOME: "/home" }),
            { A: ' a ${HOME} \\n " ' });
    });

    test("double quote escapes", () => {
        assert.deepStrictEqual(
            parseDotEnv('A="a\\nb\\t\\"c\\" \\\\ \\$ \\q # x" # comment\n', {}),
            { A: 'a\nb\t"c" \\ $ \\q # x' });
    });

    test("substitution", () => {
        const base = { HOME: "/home/user", EMPTY: "" };
        assert.deepStrictEqual(
            parseDotEnv([
                "A=${HOME}/a",
                'B="${A}:${MISSING}:${EMPTY}"',
                "C=\\${HOME} $HOME ${1x} ${HOME:-x} ${} ${HOME",
                "HOME=override",
                "D=${HOME}",
            ].join("\n"), base),
            {
                A: "/home/user/a",
                B: "/home/user/a::",
                C: "${HOME} $HOME    ${HOME",
                HOME: "override",
                D: "override",
            });
    });

    test("substitution uses the literal name", () => {
        assert.deepStrictEqual(
            parseDotEnv('A=${HOME:-x}\nB="${a b}"\n', { "HOME:-x": "odd", "a b": "space" }),
            { A: "odd", B: "space" });
    });

    test("substituted values are not expanded again", () => {
        assert.deepStrictEqual(
            parseDotEnv("A='${B}'\nC=${A}\n", { B: "nope" }),
            { A: "${B}", C: "${B}" });
    });

    test("invalid lines", () => {
        assert.throws(() => parseDotEnv("A=1\nnot a line\n", {}), /Line 2 is not in the format KEY=value/);
        assert.throws(() => parseDotEnv("1A=1\n", {}), /Line 1 is not/);
        assert.throws(() => parseDotEnv('A="abc\n', {}), /Line 1: Unterminated " quote/);
        assert.throws(() => parseDotEnv("A='a\\'b'\n", {}), /Line 1: Unexpected 'b'' after the closing ' quote/);
    });
});

suite("parseJsonEnv", () => {
    test("strings and null", () => {
        assert.deepStrictEqual(
            parseJsonEnv('{"A": "a \\"b\\"\\nc", "B": null, "C": "${HOME}"}'),
            { A: 'a "b"\nc', B: null, C: "${HOME}" });
    });

    test("invalid values", () => {
        assert.throws(() => parseJsonEnv("[]"), /Expected a JSON dictionary/);
        assert.throws(() => parseJsonEnv("null"), /Expected a JSON dictionary/);
        assert.throws(() => parseJsonEnv('{"A": 1}'), /Expected a string or null for 'A' but got 1/);
        assert.throws(() => parseJsonEnv('{"A": {}}'), /Expected a string or null for 'A'/);
        assert.throws(() => parseJsonEnv("{"), SyntaxError);
    });
});

suite("readEnvFile", () => {
    let root: string;

    setup(() => {
        root = fs.mkdtempSync(path.join(os.tmpdir(), "ansibug-envfile-"));
    });

    teardown(() => {
        fs.rmSync(root, { recursive: true, force: true });
    });

    test("dotenv file with BOM", () => {
        const file = path.join(root, ".env");
        fs.writeFileSync(file, "\uFEFFA=${B}\n");
        assert.deepStrictEqual(readEnvFile(file, { B: "b" }), { A: "b" });
    });

    test("json file", () => {
        const file = path.join(root, "env.JSON");
        fs.writeFileSync(file, '{"A": "${B}"}');
        assert.deepStrictEqual(readEnvFile(file, { B: "b" }), { A: "${B}" });
    });

    test("missing file", () => {
        const file = path.join(root, "missing.env");
        assert.throws(() => readEnvFile(file, {}), (e: Error) =>
            e.message.startsWith(`Failed to read envFile '${file}'`));
    });

    test("parse errors include the path", () => {
        const file = path.join(root, "bad.json");
        fs.writeFileSync(file, "A=1");
        assert.throws(() => readEnvFile(file, {}), (e: Error) =>
            e.message.startsWith(`Failed to parse envFile '${file}'`));
    });
});
