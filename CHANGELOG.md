# Change Log

All notable changes to the "ansibug" extension will be documented in this file.

## 0.4.0 - 2026-12-17

+ The `Debug` and `Debug with Args...` actions now run the playbook from the directory of the closest `ansible.cfg` between the playbook and the workspace folder
  + This is controlled by `ansibug.debugPlaybookCwd` and can be set to `nearestAnsibleCfg` (new default), `workspaceFolder` (old default), `playbookFolder`, or `outermostAnsibleCfg`
  + Previous behaviour would always run it from the workspace folder, set `ansibug.debugPlaybookCwd` to `workspaceFolder` to go back to the old default
  + `playbookFolder` and `workspaceFolder` will always use the playbook or workspace folders regardless of where the `ansible.cfg` might be located
+ Debugging with F5, with no `launch.json`, or a launch configuration without `cwd`, now uses `ansibug.debugPlaybookCwd` for the working directory like the `Debug` code lens actions
  + Previously no `cwd` was set so the playbook ran from the terminal's directory, usually the workspace folder but a reused debug terminal could be left in another directory
+ Added the `envFile` launch option to set environment variables from a file, it is read after the `preLaunchTask` so a task can generate:
  + A `.json` file of a dictionary, `{"ENV_KEY": "value"}` or `null` as a value to unset
  + Any other file is a dotenv `KEY=value` file with `${VAR}` substitution
  + Values in the `env` launch option still take precedence over entries in `envFile`
+ Added the `launchPrefix` launch option and `ansibug.launchPrefix` setting to run `ansible-playbook` through a command like `alai run --`

## 0.3.0 - 2026-11-17

+ Bumped the minimum VS Code version to `1.100.0`
+ Updated the development dependencies
+ Support `${workspaceFolder}` and relative paths in `ansibug.interpreterPath` and read it from the workspace folder of the debug session
+ When no interpreter is configured, try the interpreter selected in the Python Environments and Python extensions, then `.venv`/`venv` in the workspace, then `PATH`, using the first that has `ansibug` installed
+ Only set `VIRTUAL_ENV` when the interpreter is part of a virtual environment
+ Log the interpreters tried, the one used with its Python, ansibug and ansible-core versions, and the debug adapter exit status to the `Ansibug` output channel
+ Added `Debug` and `Debug with Args...` actions to playbooks, through a CodeLens at the top of the file and the editor title run menu, to debug without a launch configuration
  + The arguments are remembered per playbook and can be saved to `launch.json` with `Ansibug: Save Ansible Playbook Arguments as Launch Configuration` or cleared with `Ansibug: Clear Saved Ansible Playbook Arguments`
  + Set `ansibug.showCodeLens` to `false` to hide the CodeLens actions

## 0.2.0 - 2025-02-24

+ Added the extension option `ansibug.tempDir` to control the temporary directory used to store the Ansible launch script
+ Document the `env` option in a launch configuration for specifying environment variables

## 0.1.2 - 2024-05-03

+ Add extra logic for finding the Python interpreter in the PATH or from the settings

## 0.1.1 - 2024-05-03

+ Add basic check to verify `ansibug` can be spawned as the DAP process
+ Use the default scope for `ansibug.interpreterPath`

## 0.1.0 - 2024-05-02

+ Initial release
