import * as vscode from "vscode";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync } from "node:fs";

const execFileP = promisify(execFile);

function parseBool(v: string | null | undefined, def = false): boolean {
  if (!v) return def;
  const s = v.toLowerCase();
  return s === "1" || s === "true" || s === "yes" || s === "y";
}

function parseUriParam(
  params: URLSearchParams,
  name: string,
): vscode.Uri | null {
  const raw = params.get(name);
  if (!raw) return null;
  try {
    if (raw.startsWith("file://") || raw.startsWith("vscode-remote://")) {
      return vscode.Uri.parse(raw);
    }
    return vscode.Uri.file(raw);
  } catch {
    return null;
  }
}

function isLocalFileUri(uri: vscode.Uri): boolean {
  return uri.scheme === "file";
}

async function execGit(
  repoFsPath: string,
  args: string[],
): Promise<{ stdout: string; stderr: string }> {
  return execFileP("git", ["-C", repoFsPath, ...args], {
    encoding: "utf8",
  });
}

async function checkoutLocalRepo(
  repo: vscode.Uri,
  ref: string,
  opts: {
    pullAfter?: boolean;
    submoduleUpdate?: boolean;
  },
): Promise<void> {
  const repoPath = repo.fsPath;

  if (!existsSync(repoPath)) {
    throw new Error(`Path does not exist: ${repoPath}`);
  }

  try {
    await execGit(repoPath, ["rev-parse", "--is-inside-work-tree"]);
  } catch {
    throw new Error(`Not a Git repository: ${repoPath}`);
  }

  await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: `Checking out ${ref}`,
      cancellable: false,
    },
    async () => {
      await execGit(repoPath, ["fetch", "--all", "--prune"]);

      try {
        await execGit(repoPath, ["checkout", ref]);
      } catch (e: any) {
        await execGit(repoPath, ["checkout", "-t", `origin/${ref}`]);
      }

      if (opts.pullAfter) {
        await execGit(repoPath, ["pull", "--ff-only"]);
      }
      if (opts.submoduleUpdate) {
        await execGit(repoPath, [
          "submodule",
          "update",
          "--init",
          "--recursive",
        ]);
      }
    },
  );
}

async function openFolder(uri: vscode.Uri, newWindow: boolean): Promise<void> {
  await vscode.commands.executeCommand("vscode.openFolder", uri, newWindow);
}

async function handleCheckoutUri(uri: vscode.Uri): Promise<void> {
  const params = new URLSearchParams(uri.query);
  const ref = params.get("ref");
  const repoUri =
    parseUriParam(params, "repoUri") ?? parseUriParam(params, "repo");
  const newWindow = parseBool(params.get("newWindow"), false);

  const config = vscode.workspace.getConfiguration("gitCheckoutLink");
  const confirm = config.get<boolean>("confirmBeforeCheckout", true);
  const pullAfter = config.get<boolean>("pullAfterCheckout", false);
  const submoduleUpdate = config.get<boolean>("submoduleUpdate", false);

  if (!ref) {
    vscode.window.showErrorMessage("Missing required param: ref");
    return;
  }
  if (!repoUri) {
    vscode.window.showErrorMessage("Missing required param: repo or repoUri");
    return;
  }

  if (confirm) {
    const picked = await vscode.window.showWarningMessage(
      `Checkout "${ref}" in ${repoUri.toString()}?`,
      { modal: true },
      "Yes",
      "No",
    );
    if (picked !== "Yes") {
      return;
    }
  }

  if (isLocalFileUri(repoUri)) {
    try {
      await checkoutLocalRepo(repoUri, ref, {
        pullAfter,
        submoduleUpdate,
      });
      await openFolder(repoUri, newWindow);
      vscode.window.showInformationMessage(
        `Checked out "${ref}" and opened folder.`,
      );
    } catch (err: any) {
      vscode.window.showErrorMessage(
        `Checkout failed: ${err?.message ?? String(err)}`,
      );
    }
  } else {
    await openFolder(repoUri, true);
    vscode.window.showInformationMessage(
      `Opened remote workspace. To checkout "${ref}", run ` +
        `"Git Checkout Link: Checkout in Current Workspace" ` +
        `from the Command Palette in that window.`,
    );
  }
}

async function checkoutInWorkspace(ref?: string): Promise<void> {
  const wf = vscode.workspace.workspaceFolders;
  if (!wf || wf.length === 0) {
    vscode.window.showErrorMessage("No workspace folder is open.");
    return;
  }
  const root = wf[0].uri;
  if (!ref) {
    ref = await vscode.window.showInputBox({
      prompt: "Branch or ref to checkout",
      placeHolder: "feature/xyz",
    });
    if (!ref) return;
  }
  if (isLocalFileUri(root)) {
    try {
      await checkoutLocalRepo(root, ref, {
        pullAfter: vscode.workspace
          .getConfiguration("gitCheckoutLink")
          .get<boolean>("pullAfterCheckout", false),
        submoduleUpdate: vscode.workspace
          .getConfiguration("gitCheckoutLink")
          .get<boolean>("submoduleUpdate", false),
      });
      vscode.window.showInformationMessage(`Checked out "${ref}".`);
    } catch (err: any) {
      vscode.window.showErrorMessage(
        `Checkout failed: ${err?.message ?? String(err)}`,
      );
    }
  } else {
    try {
      await checkoutLocalRepo(root, ref, {
        pullAfter: vscode.workspace
          .getConfiguration("gitCheckoutLink")
          .get<boolean>("pullAfterCheckout", false),
        submoduleUpdate: vscode.workspace
          .getConfiguration("gitCheckoutLink")
          .get<boolean>("submoduleUpdate", false),
      });
      vscode.window.showInformationMessage(`Checked out "${ref}".`);
    } catch (err: any) {
      vscode.window.showErrorMessage(
        `Checkout failed (remote): ${err?.message ?? String(err)}`,
      );
    }
  }
}

export function activate(context: vscode.ExtensionContext) {
  context.subscriptions.push(
    vscode.window.registerUriHandler({
      handleUri: (uri) => handleCheckoutUri(uri),
    }),
  );

  context.subscriptions.push(
    vscode.commands.registerCommand(
      "git-checkout-link.checkoutUri",
      (uri?: vscode.Uri) => {
        if (!uri) {
          vscode.window.showInformationMessage("No URI provided to handler.");
          return;
        }
        return handleCheckoutUri(uri);
      },
    ),
  );

  context.subscriptions.push(
    vscode.commands.registerCommand(
      "git-checkout-link.checkoutInWorkspace",
      (ref?: string) => checkoutInWorkspace(ref),
    ),
  );
}

export function deactivate() {}
