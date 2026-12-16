import * as fs from "fs";
import * as path from "path";

/** Environment variables from an env file, null unsets the variable. */
export type EnvFileVars = { [key: string]: string | null };

const LINE = /^(?:export\s+)?([A-Za-z_][\w.-]*)\s*=\s*(.*)$/;
const DOUBLE_ESCAPES: { [key: string]: string } = { n: "\n", r: "\r", t: "\t", '"': '"', "\\": "\\", $: "$" };

/**
 * Reads the env file of a launch configuration.
 *
 * A file ending with .json must contain an object of string or null values
 * which are used as is. Any other file is parsed with parseDotEnv.
 * @param envFile - The path to the env file.
 * @param baseEnv - The environment used for ${VAR} substitutions in a dotenv
 * file when the variable is not defined earlier in the file.
 * @returns The environment variables in the file.
 */
export function readEnvFile(envFile: string, baseEnv: NodeJS.ProcessEnv): EnvFileVars {
    let content: string;
    try {
        content = fs.readFileSync(envFile, "utf8");
    } catch (e) {
        throw new Error(`Failed to read envFile '${envFile}': ${(e as Error).message}`);
    }
    // Strip the BOM as some editors on Windows add it.
    content = content.replace(/^\uFEFF/, "");

    try {
        return path.extname(envFile).toLowerCase() === ".json"
            ? parseJsonEnv(content)
            : parseDotEnv(content, baseEnv);
    } catch (e) {
        throw new Error(`Failed to parse envFile '${envFile}': ${(e as Error).message}`);
    }
}

/**
 * Parses a JSON env file, an object of string values or null to unset.
 * @param content - The file content.
 * @returns The environment variables.
 */
export function parseJsonEnv(content: string): EnvFileVars {
    const data: unknown = JSON.parse(content);
    if (typeof data !== "object" || data === null || Array.isArray(data)) {
        throw new Error("Expected a JSON dictionary of environment variables");
    }

    const env: EnvFileVars = {};
    for (const [key, value] of Object.entries(data)) {
        if (typeof value !== "string" && value !== null) {
            throw new Error(`Expected a string or null for '${key}' but got ${JSON.stringify(value)}`);
        }
        env[key] = value;
    }
    return env;
}

/**
 * Parses a dotenv file of KEY=value lines.
 *
 * + Blank lines and lines starting with # are ignored
 * + A line can start with "export ", export KEY=value is the same as KEY=value
 * + Unquoted values are trimmed and end at ' #' for an inline comment
 * + Single quoted values are literal
 * + Double quoted values support the escapes \n, \r, \t, \", \\ and \$
 * + ${VAR} in unquoted and double quoted values is replaced by VAR defined
 *   earlier in the file, then from baseEnv, otherwise an empty string. The
 *   text inside ${...} is the literal variable name, there is no shell syntax
 *   like ${VAR:-default}. Use \$ for a literal $. Bare $VAR is not
 *   substituted.
 *
 * Values cannot span multiple lines, use \n in a double quoted value or a
 * JSON env file instead.
 * @param content - The file content.
 * @param baseEnv - The environment for substitutions not defined in the file.
 * @returns The environment variables.
 */
export function parseDotEnv(content: string, baseEnv: NodeJS.ProcessEnv): EnvFileVars {
    const env: { [key: string]: string } = {};
    const lookup = (name: string) => env[name] ?? baseEnv[name] ?? "";

    content.split(/\r?\n/).forEach((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line || line.startsWith("#")) {
            return;
        }

        const m = LINE.exec(line);
        if (!m) {
            throw new Error(`Line ${idx + 1} is not in the format KEY=value`);
        }
        const [, key, rawValue] = m;

        try {
            env[key] = parseValue(rawValue, lookup);
        } catch (e) {
            throw new Error(`Line ${idx + 1}: ${(e as Error).message}`);
        }
    });

    return env;
}

function parseValue(raw: string, lookup: (name: string) => string): string {
    const quote = raw[0];
    if (quote !== "'" && quote !== '"') {
        const comment = raw.search(/\s#/);
        const value = (comment === -1 ? raw : raw.slice(0, comment)).trim();
        return value.replace(/\\\$|\$\{([^}]*)\}/g, (match, name?: string) =>
            name === undefined ? "$" : lookup(name));
    }

    let end = 1;
    while (end < raw.length && raw[end] !== quote) {
        // Only double quotes have escapes.
        end += quote === '"' && raw[end] === "\\" ? 2 : 1;
    }
    if (end >= raw.length) {
        throw new Error(`Unterminated ${quote} quote`);
    }

    const rest = raw.slice(end + 1).trim();
    if (rest && !rest.startsWith("#")) {
        throw new Error(`Unexpected '${rest}' after the closing ${quote} quote`);
    }

    const value = raw.slice(1, end);
    if (quote === "'") {
        return value;
    }
    return value.replace(/\\(.)|\$\{([^}]*)\}/g, (match, escaped?: string, name?: string) => {
        if (escaped !== undefined) {
            return DOUBLE_ESCAPES[escaped] ?? match;
        }
        return lookup(name!);
    });
}
