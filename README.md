# VSCode Extension for Debugging Ansible Playbooks
This extension add debugging support for Ansible playbooks to Visual Studio Code.
This extension has no official affiliation or endorsement with Ansible and Red Hat and is a community project.

## Features
Debugging support comes from the [ansibug](https://pypi.org/project/ansibug/) Python module.
It can set breakpoints through Ansible playbook and task files and step through the tasks inside that file like a normal debugger.

![](images/set_breakpoint.gif)

A playbook can be debugged without a launch configuration through the `Debug` and `Debug with Args...` actions shown above the playbook and in the editor title run menu.
`Debug with Args...` prompts for the `ansible-playbook` arguments, like `-i inventory.ini -e key=value`, and remembers them for that playbook.
Use `Ansibug: Save Ansible Playbook Arguments as Launch Configuration` to add them to `launch.json`, or `Ansibug: Clear Saved Ansible Playbook Arguments` to forget them.
When the launch configuration does not set `cwd`, the playbook is run from the directory of the `ansible.cfg` closest to it, searching up to the workspace folder.
This means that Ansible will load that config and relative paths are resolved from there.
If there is no `ansible.cfg`, or `ANSIBLE_CONFIG` is set, it is run from the workspace folder.
The `ansibug.debugPlaybookCwd` option can be used to change this behaviour.

A launch configuration can set environment variables for `ansible-playbook` with `env`, `envFile`, or both.
`envFile` is a path to a file of environment variables, an `envFile` with a relative path is resolved from the workspace folder.
Use `preLaunchTask` to generate this file dynamically if required as it is read after that task is run.
Values in the `env` launch configuration still take precedence over the file and a value of `null` in `env` unsets the variable.

If the file ends with `.json` it must be a JSON dictionary of string values, or `null` to unset the variable, and the values are used as is.
This is the simplest format for a tool to generate as values with quotes, newlines, or `$` need no special handling.

```json
{
    "ANSIBLE_CONFIG": "/path/to/ansible.cfg",
    "ANSIBLE_STDOUT_CALLBACK": null
}
```

Any other file uses the dotenv format of `KEY=value` lines:

+ Blank lines and lines starting with `#` are ignored
+ A line can start with `export `, so `export KEY=value` is the same as `KEY=value`
+ Unquoted values have surrounding whitespace and a ` # comment` removed
+ Single quoted values are used as is with no variable expansion
+ Double quoted values support the escapes `\n`, `\r`, `\t`, `\"`, `\\`, and `\$`
+ `${VAR}` in unquoted and double quoted values is replaced by `VAR` defined earlier in the file, then from the VS Code environment
  + The text inside `${...}` is the literal variable name, there is no shell syntax like `${VAR:-default}`
  + Only earlier lines in the file and the VS Code environment are used, `env` in the launch configuration and later lines in the file are not
  + Use `\$` for a literal `$`, a bare `$VAR` is not replaced
  + If the variable specified is not set earlier in the file or in the VS Code environment, it will be turned into an empty string
+ Values cannot span multiple lines, use `\n` in a double quoted value or a JSON file instead

```
# Comment
export ANSIBLE_CONFIG=${HOME}/ansible.cfg
ANSIBLE_VAULT_PASSWORD_FILE='/path/with $dollar'
MESSAGE="line 1\nline 2"
```

The `launchPrefix` launch option, or the `ansibug.launchPrefix` setting, runs the `ansible-playbook` process through a command that sets up its environment, like `alai run --` or `uv run --`.
For example, to have every launch configuration and the `Debug` actions in a workspace use the collections from `alai`, add this to `.vscode/settings.json`:

```json
{
    "ansibug.launchPrefix": ["alai", "run", "--"]
}
```

A `launchPrefix` in a launch configuration takes precedence over the setting, set it to `[]` to run without a prefix.

The prefix runs the Python interpreter the extension has already picked to run `ansibug`, see [Extension Settings](#extension-settings), so that interpreter must have `ansibug` and `ansible-core` installed before the first launch.
For a prefix like `uv run --` that syncs a `.venv`, run `uv sync` once to create it, otherwise the extension may fall back to another interpreter.
The prefix then keeps the `.venv` in sync on each launch.

See the [ansibug documentation](https://jborean93.github.io/ansibug/) for more information on how this works with Ansible.

## Requirements
The following Python requirements must be met before using this extension:

+ [ansibug](https://github.com/jborean93/ansibug)
+ `Ansible` must also be installed for `ansibug` to interact with

For Windows users, this extension can be used with remote extensions like `Remote -WSL`, `Remote - SSH`, and `Remove - Containers`.
This extension can run alongside the official [vscode-ansible](https://github.com/ansible/vscode-ansible) extension.

## Extension Settings
This extension contributes the following settings:

+ `ansibug.interpreterPath`: Path to the `python`/`python3` executable where Ansible and `ansibug` is installed
+ `ansibug.logFile`: Path to a log file to store any logging information during a run
+ `ansibug.logLevel`: The logging level to configure for the debug server
+ `ansibug.showCodeLens`: Show the `Debug` and `Debug with Args...` actions at the top of playbooks, defaults to `true`
+ `ansibug.debugPlaybookCwd`: The default working directory to run a playbook from when the launch configuration does not set `cwd`
  + `nearestAnsibleCfg` (default): the directory of the `ansible.cfg` closest to the playbook, walking up from the playbook directory to the workspace folder
  + `outermostAnsibleCfg`: the directory of the `ansible.cfg` closest to the workspace folder, walking down from the workspace folder to the playbook directory
  + `workspaceFolder`: always the workspace folder
  + `playbookFolder`: always the directory of the playbook
+ `ansibug.launchPrefix`: A command, and its arguments, to run the `ansible-playbook` process through, like `["alai", "run", "--"]`, when the launch configuration does not set `launchPrefix`

This extension will also use the setting `ansible.python.interpreterPath` set by the official `vscode-ansible` extension as a fallback value for `ansibug.interpreterPath`.
Both settings support `${workspaceFolder}`, and a relative path is resolved from the workspace folder.

If neither setting is set, the first of these interpreters that can run `ansibug` is used:

+ The interpreter selected in the [Python Environments](https://marketplace.visualstudio.com/items?itemName=ms-python.vscode-python-envs) extension, if installed
+ The interpreter selected in the [Python](https://marketplace.visualstudio.com/items?itemName=ms-python.python) extension, if installed
+ A `.venv` or `venv` virtual environment in the workspace folder
+ `python3` or `python` from `PATH`
