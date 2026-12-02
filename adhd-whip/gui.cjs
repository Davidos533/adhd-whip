const { Schema } = require("effect");
const { Command, Ipc, Plugin, SettingsPage, Slot } = require("@opencode/plugin/gui");

const hitCounter = Ipc.define({
  id: "adhd-whip.hits",
  state: Schema.Number,
  methods: { increment: {} },
  events: { milestone: Schema.Number },
});

function isMilestone(count) {
  if (count >= 10000) return count % 10000 === 0;
  if (count > 1000) return count % 500 === 0;
  if (count >= 250) return count % 50 === 0;
  return count === 10 || count === 50 || count === 100 || count === 200;
}

const asciiDigits = {
  0: [" ### ", "#   #", "#   #", "#   #", "#   #", "#   #", " ### "],
  1: ["  #  ", " ##  ", "  #  ", "  #  ", "  #  ", "  #  ", "#####"],
  2: [" ### ", "#   #", "    #", "   # ", "  #  ", " #   ", "#####"],
  3: ["#### ", "    #", "    #", " ### ", "    #", "    #", "#### "],
  4: ["   # ", "  ## ", " # # ", "#  # ", "#####", "   # ", "   # "],
  5: ["#####", "#    ", "#    ", "#### ", "    #", "#   #", " ### "],
  6: [" ### ", "#    ", "#    ", "#### ", "#   #", "#   #", " ### "],
  7: ["#####", "    #", "   # ", "  #  ", "  #  ", " #   ", " #   "],
  8: [" ### ", "#   #", "#   #", " ### ", "#   #", "#   #", " ### "],
  9: [" ### ", "#   #", "#   #", " ####", "    #", "    #", " ### "],
  ",": [" ", " ", " ", " ", " ", " ", " "],
};

function asciiCount(text) {
  if (text === undefined) return "\n\n\n...\n\n\n";
  const digits = [...text].map(character => asciiDigits[character]);
  return Array.from({ length: 7 }, (_, row) => digits.map(digit => digit[row]).join(" ")).join("\n");
}

function makeCounter() {
  const badge = document.createElement("div");
  Object.assign(badge.style, {
    position: "absolute",
    right: "0",
    top: "17lh",
    width: "6ch",
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    alignContent: "end",
    justifyItems: "center",
    whiteSpace: "nowrap",
  });
  const value = document.createElement("pre");
  Object.assign(value.style, {
    margin: "0", border: "0", padding: "0", background: "transparent",
    font: "inherit", whiteSpace: "pre", lineHeight: "1.08",
  });
  const format = new Intl.NumberFormat("en-US");
  badge.append(value);

  return {
    badge,
    show(count) {
      const formatted = count === undefined ? undefined : format.format(count);
      const art = asciiCount(formatted);
      value.textContent = art;
      const columns = Math.max(1, art.indexOf("\n"));
      value.style.fontSize = `${Math.min(0.3, 6 / columns)}em`;
    },
  };
}

function celebrateMilestone(badge, count, streak = false) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const colors = streak ? ["#fff", "#fff9df", "#ffed96"] : ["#fff", "#fff5c2", "#ffe083"];
  const glow = streak
    ? "0 0 0.2em #fff, 0 0 0.53em #ffdb70, 0 0 0.85em #ff9b38, 0 1px 2px #271000"
    : "0 0 0.24em #fff1ad, 0 0 0.55em #ff9b38, 0 1px 2px #271000";
  const glyphs = ["*", "+", ".", ":", "o"];
  const scale = streak ? 1.45 : 1;
  const particles = (count >= 1000 ? 18 : 12) + (streak ? 6 : 0);
  for (let i = 0; i < particles; i++) {
    const particle = document.createElement("span");
    particle.textContent = glyphs[i % glyphs.length];
    Object.assign(particle.style, {
      position: "absolute",
      left: "50%",
      ...(streak ? { top: "1em" } : { bottom: "0" }),
      color: colors[i % colors.length],
      fontSize: `${(i % 4 === 0 ? 1.12 : 0.86) * scale}em`,
      fontWeight: "bold",
      textShadow: glow,
    });
    badge.append(particle);
    const angle = (i / particles) * 2 * Math.PI;
    const radius = (count >= 1000 ? 4.2 : 3.1) + (i % 4) * 0.55;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius - 1.2;
    const animation = particle.animate([
      { transform: "translate(-50%, 0)", opacity: 1, offset: 0 },
      { transform: `translate(calc(-50% + ${x * 0.7}em), ${y * 0.7}em)`, opacity: 1, offset: 0.48 },
      { transform: `translate(calc(-50% + ${x}em), ${y}em) scale(.55)`, opacity: 0 },
    ], { duration: 500 + (i % 4) * 60, easing: "cubic-bezier(.18,.65,.35,1)" });
    animation.onfinish = () => particle.remove();
    animation.oncancel = () => particle.remove();
  }
}

function makeStreak() {
  const duration = 15_000;
  const timerSeconds = 10;
  const badge = document.createElement("div");
  badge.dataset.cowboyStreak = "";
  badge.hidden = true;
  Object.assign(badge.style, {
    position: "absolute",
    left: `${cowboyBodyColumn + 8}ch`,
    top: "3lh",
    transform: "translateX(-50%)",
    textAlign: "center",
    color: "#fff0be",
  });
  const value = document.createElement("div");
  // Seven digit rows at this scale are half the height of the eleven-row sprite.
  value.style.fontSize = `${11 / 14}em`;
  const track = document.createElement("div");
  Object.assign(track.style, {
    fontSize: "0.65em",
    marginTop: "1.5em",
    transform: "scaleY(0.7)",
  });
  track.hidden = true;
  badge.append(value, track);

  let count = 0;
  let deadline = 0;
  let timer;
  const format = new Intl.NumberFormat("en-US");

  function update() {
    const remaining = deadline - performance.now();
    if (remaining <= 0) {
      reset();
      return;
    }
    const seconds = Math.ceil(remaining / 1000);
    track.textContent = `[${"#".repeat(seconds)}${"-".repeat(timerSeconds - seconds)}]`;
    track.hidden = false;
    const nextStep = remaining - (seconds - 1) * 1000;
    timer = setTimeout(update, Math.ceil(nextStep));
  }

  function reset() {
    clearTimeout(timer);
    count = 0;
    deadline = 0;
    track.hidden = true;
    badge.hidden = true;
  }

  return {
    badge,
    hit() {
      const now = performance.now();
      count = now < deadline ? count + 1 : 1;
      deadline = now + duration;
      value.textContent = asciiCount(format.format(count));
      badge.hidden = false;
      track.hidden = true;
      clearTimeout(timer);
      timer = setTimeout(update, duration - timerSeconds * 1000);
      if (isMilestone(count)) celebrateMilestone(badge, count, true);
    },
    reset,
  };
}

const VOLUME_KEY = "adhd-whip.volume";

function readVolume() {
  try {
    const stored = localStorage.getItem(VOLUME_KEY);
    if (stored === null) return 50;
    const value = Number(stored);
    return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 50;
  } catch {
    return 50;
  }
}

function saveVolume(value) {
  try {
    localStorage.setItem(VOLUME_KEY, String(value));
  } catch {
    // Storage can be unavailable in an embedded preview.
  }
}

module.exports = Plugin.define({
  main(ctx) {
    const stored = ctx.storage.store("hits", { schema: Schema.Number, initial: 0 });
    const provider = ctx.provide(hitCounter, {
      state: () => stored.value,
      increment() {
        const count = stored.value + 1;
        stored.set(count);
        provider.changed();
        if (isMilestone(count)) provider.emit("milestone", count);
      },
    });
  },
  setup(ctx) {
    const { createEffect } = require("solid-js");
    const savedVolume = readVolume();
    const sound = createWhipSound();
    const overlay = document.createElement("div");
    const stage = document.createElement("pre");
    stage.setAttribute("aria-hidden", "true");
    stage.dataset.adhdWhip = "";
    Object.assign(overlay.style, {
      bottom: "14px",
      color: "#ffcd89",
      direction: "ltr",
      font: 'clamp(3px, .96vw, 16px)/1.15 Consolas, "Courier New", monospace',
      fontVariantLigatures: "none",
      pointerEvents: "none",
      position: "fixed",
      right: "12px",
      textShadow: "0 1px 3px #000, 0 0 5px #000",
      userSelect: "none",
      whiteSpace: "pre",
      zIndex: "30",
    });
    Object.assign(stage.style, {
      background: "transparent", border: "0", margin: "0", padding: "0",
      font: "inherit", whiteSpace: "inherit",
    });
    const counter = ctx.main(hitCounter);
    const countView = makeCounter();
    const streak = makeStreak();
    countView.badge.setAttribute("aria-hidden", "true");
    streak.badge.setAttribute("aria-hidden", "true");
    const cowboyButton = document.createElement("button");
    cowboyButton.type = "button";
    cowboyButton.setAttribute("aria-label", "Cowboy: Crack the whip");
    Object.assign(cowboyButton.style, {
      position: "absolute",
      // Cover the 16-column sprite and its three-column lean in either direction.
      left: `${cowboyBodyColumn - 3}ch`,
      top: "11lh",
      width: "22ch",
      height: "11lh",
      font: "inherit",
      padding: "0",
      border: "0",
      background: "transparent",
      cursor: "pointer",
      pointerEvents: "auto",
    });
    overlay.append(stage, countView.badge, streak.badge, cowboyButton);
    sound.setVolume(savedVolume / 100);

    counter.on("milestone", count => celebrateMilestone(countView.badge, count));

    const animation = createCowboyAnimation(stage, undefined, renderCowboyFrame, sound, () => {
      streak.hit();
      void counter.increment({ signal: ctx.signal }).catch(error => {
        if (!ctx.signal.aborted) console.warn("Could not save the whip hit counter:", error);
      });
    });
    cowboyButton.addEventListener("click", animation.play);
    countView.show(counter.state());
    animation.setHitCount(counter.state() ?? 0);
    createEffect(() => {
      const count = counter.state();
      countView.show(count);
      animation.setHitCount(count ?? 0);
    });
    ctx.add(Slot, { at: "window.bottom", render: () => overlay });
    ctx.add(Command, {
      id: "crack",
      title: "Cowboy: Crack the whip",
      keywords: "cowboy whip crack",
      bind: "f8",
      run: animation.play,
    });

    if (ctx.ui?.SettingsLayout && ctx.ui.SettingsSection && ctx.ui.SettingsRow) {
      ctx.add(SettingsPage, {
        id: "adhd-whip",
        title: "ADHD Whip",
        entries: [
          {
            id: "adhd-whip.volume",
            title: "Whip volume",
            description: "Loudness of the cowboy's whip.",
            keywords: "cowboy whip sound audio f8",
          },
        ],
        render: () => {
          const { createComponent } = require("solid-js");
          return createComponent(ctx.ui.SettingsLayout, {
            title: "ADHD Whip",
            description: "A tiny ASCII cowboy for OpenCode Desktop.",
            children: createComponent(ctx.ui.SettingsSection, {
              title: "Sound",
              children: createComponent(ctx.ui.SettingsRow, {
                id: "adhd-whip.volume",
                title: "Whip volume",
                description: "Adjust how loud the whip sounds. The value is saved on this computer.",
                children: makeVolumeControl(),
              }),
            }),
          });
        },
      });
    }

    function makeVolumeControl() {
      const wrap = document.createElement("div");
      Object.assign(wrap.style, {
        alignItems: "center",
        display: "flex",
        gap: "10px",
      });
      const input = document.createElement("input");
      input.type = "range";
      input.min = "0";
      input.max = "100";
      input.step = "5";
      input.value = String(readVolume());
      input.setAttribute("aria-label", "Whip volume");
      Object.assign(input.style, {
        accentColor: "#ffcd89",
        cursor: "pointer",
        width: "180px",
      });
      const value = document.createElement("span");
      value.textContent = `${input.value}%`;
      Object.assign(value.style, {
        fontVariantNumeric: "tabular-nums",
        minWidth: "4ch",
        textAlign: "right",
      });
      input.addEventListener("input", () => {
        const next = Number(input.value);
        sound.setVolume(next / 100);
        saveVolume(next);
        value.textContent = `${next}%`;
      });
      wrap.append(input, value);
      return wrap;
    }

    function handleMiddleButton(event) {
      if (event.button !== 1 || !stage.isConnected) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.type === "mousedown") animation.play();
    }

    window.addEventListener("mousedown", handleMiddleButton, true);
    window.addEventListener("auxclick", handleMiddleButton, true);
    return () => {
      animation.stop();
      streak.reset();
      cowboyButton.removeEventListener("click", animation.play);
      window.removeEventListener("mousedown", handleMiddleButton, true);
      window.removeEventListener("auxclick", handleMiddleButton, true);
    };
  },
});
