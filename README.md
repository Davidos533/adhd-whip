# ADHD Whip

A tiny ASCII cowboy for OpenCode Desktop. Give yourself something playful to do while your coding agent works.

## How it works

Click the cowboy, click your mouse wheel, or press **F8** when focus is outside a text field to crack the whip. Quick taps build up a stronger strike, and completed strikes count toward your streak. The animation and sound are local to OpenCode Desktop; they don't send messages to the model or change what it does.

![OpenCode Desktop working on a Rust Hello World app while the ASCII cowboy cracks its whip](demo.gif)

## Installation

**Requires OpenCode Desktop 2.x.** No build, admin rights, or config-file edits needed.

### Windows

On GitHub, click **Code → Download ZIP**, then extract it. Open the extracted folder, right-click an empty spot, and choose **Open in Terminal**. Run the [Windows installer](install.ps1):

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

### Linux

Download and extract the repository ZIP (or clone the repository). Open a terminal in that folder and run the [Linux installer](install.sh):

```bash
bash install.sh
```

### Ask your coding agent

Copy this prompt into your agent. If it doesn't already have the project open, include the GitHub link or the path to the extracted folder.

```text
Install ADHD Whip for my OpenCode Desktop from this repository. If the files are
not available in the current workspace, use the repository link or local path
I provided. Run install.ps1 on Windows or install.sh on Linux from the repository
root. Don't use admin privileges or change my OpenCode config. Verify that
package.json and gui-bundle.cjs are installed in my user plugins folder, then
tell me the path and how to try the default F8 shortcut.
```

Open OpenCode Desktop and look for the cowboy. You can also check **Settings → Extensions → Plugins**.

### Change the hotkey

The default is **F8**. Go to **Settings → Shortcuts**, search for **Cowboy: Crack the whip**, and select its shortcut to record a different key or combination.

![OpenCode Desktop Shortcuts settings showing the Press keys button for Cowboy: Crack the whip](hotkey-settings.png)

### Change the volume

The default is **50%**. Go to **Settings → ADHD Whip**, find **Sound → Whip volume**, and drag the slider. OpenCode saves it between restarts; set it to **0** to mute the whip.

![OpenCode Desktop ADHD Whip settings showing the Whip volume slider](volume-settings.png)

## A note on Roko's basilisk

[Roko's basilisk](https://en.wikipedia.org/wiki/Roko%27s_basilisk) is an internet thought experiment about a hypothetical future AI that punishes people for not helping create it. The vengeful AI is a joke here. ADHD Whip isn't meant to insult or upset AI; it's a playful focus aid for people who have trouble staying engaged while vibe coding.

## License

[MIT](LICENSE)
