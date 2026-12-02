const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");

const html = readFileSync(join(__dirname, "..", "cowboy-preview.html"), "utf8");
const engine = html.match(/<script data-cowboy-engine>([\s\S]+?)<\/script>/)[1];

function player(sound, onImpact) {
  let time = 0;
  let id = 0;
  const timers = new Map();
  const seen = [];
  const stage = { textContent: "" };
  let colors;
  const create = vm.runInNewContext(`${engine}\ncreateCowboyAnimation`, {
    performance: { now: () => time },
    setTimeout(callback, delay) {
      timers.set(++id, { callback, at: time + delay });
      return id;
    },
    clearTimeout: key => timers.delete(key),
  });
  const animation = create(stage, label => seen.push({ label, image: stage.textContent, time, colors }),
    (target, lines, frameColors) => {
      target.textContent = lines.join("\n");
      colors = frameColors;
    }, sound, onImpact);
  return {
    ...animation,
    seen,
    advance(ms) {
      const end = time + ms;
      for (;;) {
        const next = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > end) break;
        timers.delete(next[0]);
        time = next[1].at;
        next[1].callback();
      }
      time = end;
    },
  };
}

test("the counter is notified only by completed hits, including a charged hit", () => {
  let count = 0;
  const session = player(undefined, () => count++);
  for (let i = 0; i < 8; i++) session.next();
  assert.equal(count, 0);
  session.play();
  for (let i = 1; i < 7; i++) {
    session.advance(70);
    session.play();
  }
  assert.equal(count, 0);
  session.advance(1000);
  assert.equal(count, 1);
  session.play();
  session.advance(1000);
  assert.equal(count, 2);
});

function guiTestRuntime(globals = {}) {
  const gui = readFileSync(join(__dirname, "gui.cjs"), "utf8");
  const module = { exports: {} };
  return vm.runInNewContext(`${gui}\n({ plugin: module.exports, asciiCount })`, {
    module,
    require: name => name === "effect"
      ? { Schema: { Number } }
      : { Ipc: { define: definition => definition }, Plugin: { define: definition => definition } },
    ...globals,
  });
}

test("the ASCII streak shows its timer only during the last ten of fifteen seconds", () => {
  let now = 0;
  let onHit;
  let overlay;
  let total = 250;
  let onLifetimeMilestone;
  let playCount = 0;
  const bursts = [];
  const timers = new Map();
  let timerId = 0;
  const { plugin } = guiTestRuntime({
    document: {
      createElement: tagName => ({
        tagName,
        dataset: {}, style: {}, children: [],
        setAttribute() {},
        append(...children) { this.children.push(...children); },
        animate() { bursts.push(this); return {}; },
        addEventListener(type, listener) { this[type] = listener; },
        removeEventListener(type) { delete this[type]; },
      }),
    },
    require: name => ({
      effect: { Schema: { Number } },
      "@opencode/plugin/gui": {
        Command: "command", Slot: "slot",
        Ipc: { define: definition => definition }, Plugin: { define: definition => definition },
      },
      "solid-js": { createEffect: effect => effect() },
    })[name],
    window: { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false }) },
    performance: { now: () => now },
    setTimeout(callback, delay) {
      timers.set(++timerId, { callback, at: now + delay });
      return timerId;
    },
    clearTimeout: id => timers.delete(id),
    cowboyBodyColumn: 144,
    renderCowboyFrame() {},
    createWhipSound() {},
    createCowboyAnimation(_stage, _frame, _render, _sound, impact) {
      onHit = impact;
      return { play() { playCount++; }, setHitCount() {}, stop() {} };
    },
  });
  function advanceTo(time) {
    now = time;
    for (const [id, { at, callback }] of timers) {
      if (at > time) continue;
      timers.delete(id);
      callback();
    }
  }
  let crackCommand;
  const dispose = plugin.setup({
    main: () => ({
      state: () => total,
      on(_event, listener) { onLifetimeMilestone = listener; },
      async increment() { total++; },
    }),
    add(slot, config) {
      if (slot === "slot") overlay = config.render();
      if (slot === "command" && config.id === "crack") crackCommand = config;
    },
  });
  assert.equal(crackCommand?.bind, "f8", "OpenCode can expose the whip shortcut for remapping");
  const streak = overlay.children.find(child => "cowboyStreak" in child.dataset);
  assert.ok(streak?.hidden, "the streak starts hidden");
  const [value, track] = streak.children;
  assert.ok(!parseFloat(overlay.style.paddingRight), "the tally does not push the cowboy left");
  const cowboyButton = overlay.children.find(child => child.tagName === "button");
  assert.ok(cowboyButton, "the cowboy can be clicked");
  assert.equal(overlay.style.pointerEvents, "none");
  assert.equal(cowboyButton.style.pointerEvents, "auto");
  cowboyButton.click();
  cowboyButton.click();
  assert.equal(playCount, 2);
  crackCommand.run();
  assert.equal(playCount, 3);

  onHit();
  assert.equal(streak.hidden, false);
  assert.equal(value.textContent.split("\n").at(-1), "#####");
  assert.equal(track.hidden, true);
  advanceTo(4999);
  assert.equal(track.hidden, true);
  advanceTo(5000);
  assert.equal(track.hidden, false);
  assert.equal(track.textContent, "[##########]");
  advanceTo(10000);
  assert.equal(track.textContent, "[#####-----]");
  onHit();
  assert.equal(value.textContent.split("\n")[0], " ### ");
  assert.equal(track.hidden, true);
  advanceTo(15000);
  assert.equal(track.textContent, "[##########]");
  advanceTo(24999);
  assert.equal(track.textContent, "[#---------]");
  assert.equal(streak.hidden, false);
  advanceTo(25000);
  assert.equal(streak.hidden, true);
  assert.equal(total, 252);
  onHit();
  assert.equal(value.textContent.split("\n")[0], "  #  ");
  now = 40000;
  onHit(); // A hit can arrive after the deadline before a suspended timer runs.
  assert.equal(value.textContent.split("\n")[0], "  #  ");
  for (let i = 0; i < 8; i++) onHit();
  assert.equal(bursts.length, 0);
  onHit();
  const streakParticles = bursts.splice(0);
  assert.ok(streakParticles.length > 0, "the tenth hit celebrates the streak");
  onHit();
  assert.equal(bursts.length, 0);
  onLifetimeMilestone(250);
  assert.ok(bursts.length > 0, "the lifetime tally still celebrates separately");
  assert.ok(parseFloat(streakParticles[0].style.fontSize) > parseFloat(bursts[0].style.fontSize));
  assert.notEqual(streakParticles[0].style.textShadow, bursts[0].style.textShadow);
  dispose();
  assert.equal(cowboyButton.click, undefined);
  assert.equal(timers.size, 0);
});

test("the counter draws seven-line ASCII numbers with a wider gap between thousands", () => {
  const { asciiCount } = guiTestRuntime();
  assert.equal(asciiCount("10"), [
    "  #    ### ", " ##   #   #", "  #   #   #", "  #   #   #",
    "  #   #   #", "  #   #   #", "#####  ### ",
  ].join("\n"));
  const rows = asciiCount("10,000").split("\n");
  assert.equal(rows.length, 7);
  assert.equal(rows[6], "#####  ###     ###   ###   ### ");
});

test("saved counts resume across plugin reloads and jubilees are emitted at the right totals", () => {
  const { plugin } = guiTestRuntime();
  let saved = 9;
  let handler;
  let published;
  const jubilees = [];
  const ctx = {
    storage: {
      store(key) {
        assert.equal(key, "hits");
        return { get value() { return saved; }, set(count) { saved = count; } };
      },
    },
    provide(_, methods) {
      handler = methods;
      return {
        changed() { published = methods.state(); },
        emit(name, count) { assert.equal(name, "milestone"); jubilees.push(count); },
      };
    },
  };
  plugin.main(ctx);
  handler.increment();
  assert.equal(published, 10);
  plugin.main(ctx);
  assert.equal(handler.state(), 10);
  for (const before of [48, 49, 99, 149, 199, 249, 299, 349, 949, 999, 1099, 1499, 1999, 2499, 9999, 10049, 19999]) {
    saved = before;
    handler.increment();
  }
  assert.deepEqual(jubilees, [10, 50, 100, 200, 250, 300, 350, 950, 1000, 1500, 2000, 2500, 10000, 20000]);
});

test("milestones recolor the cowboy without changing the creased hat and curled brim", () => {
  const session = player();
  const latest = () => session.seen.at(-1);
  const original = latest().image;
  const rows = original.split("\n");
  assert.ok(rows[11].includes(String.raw`.-\__/-.`));
  assert.ok(rows[12].includes(String.raw`\__/---o----\__/`));
  assert.match(original, /\[==\]/);
  assert.match(original, /__\/\|    \|\\__/);
  for (const count of [9, 10, 49, 50, 99, 100, 250]) {
    session.setHitCount(count);
    assert.equal(latest().image, original);
    const hasColor = (row, color) => latest().colors[row]?.includes(color) ?? false;
    assert.equal(hasColor(15, "#ff4a56"), count >= 10);
    assert.equal(hasColor(21, "#754625"), count >= 50);
    assert.equal(hasColor(11, "#82512e"), count >= 100);
    assert.equal(hasColor(12, "#82512e"), count >= 100);
  }
});

test("rainbow sparks begin on the 200th completed hit and persist", () => {
  for (const [savedCount, expected] of [[198, false], [199, true], [200, true]]) {
    const session = player();
    session.setHitCount(savedCount);
    session.play();
    session.advance(1000);
    const [impact] = cracks(session);
    const sparkColors = impact.colors.flatMap(row => row.slice(0, 65)).filter(Boolean);
    assert.equal(new Set(sparkColors).size >= 5, expected);
  }
});

test("the sound triggers once with the impact and stays silent when stepping frames", () => {
  const sounds = [];
  const session = player({ unlock() {}, crack: power => sounds.push(power), dispose() {} });
  for (let i = 0; i < 7; i++) session.next();
  assert.deepEqual(sounds, []);
  session.play();
  session.advance(300);
  assert.deepEqual(sounds, []);
  session.advance(100);
  assert.equal(cracks(session).length, 2); // One manual frame, one animated impact.
  assert.deepEqual(sounds, [0]);
  session.advance(1000);
  assert.deepEqual(sounds, [0]);

  session.play();
  for (let i = 1; i < 7; i++) {
    session.advance(70);
    session.play();
  }
  session.advance(1000);
  assert.deepEqual(sounds, [0, 1]);
});

test("charging makes repeated whooshes before the crack, and stepping cancels them", () => {
  const sounds = [];
  const session = player({
    unlock() {},
    whoosh: (tempo, remaining) => sounds.push({ tempo, remaining }),
    stopWhoosh: () => sounds.push("stop"),
    crack: () => sounds.push("crack"),
  });
  session.play();
  session.advance(70);
  assert.deepEqual(sounds, []);
  session.play();
  assert.equal(sounds.length, 1);
  for (let i = 0; i < 6; i++) {
    session.advance(70);
    session.play();
  }
  assert.ok(sounds.length >= 2);
  assert.ok(sounds.every(sound => sound.tempo > 0 && sound.remaining > 0));
  session.advance(600);
  assert.equal(sounds.at(-1), "crack");

  session.play();
  session.advance(70);
  session.play();
  assert.ok(sounds.at(-1).tempo > 0);
  session.next();
  assert.equal(sounds.at(-1), "stop");
  const soundCount = sounds.length;
  session.advance(1000);
  assert.equal(sounds.length, soundCount);
});

test("each charge range shuffles its own three stereo recordings without back-to-back repeats", () => {
  const recordings = readFileSync(join(__dirname, "whip-recordings.js"), "utf8");
  const played = [];
  class AudioContext {
    state = "running";
    createBuffer(channels, length, rate) {
      assert.equal(channels, 2);
      assert.equal(rate, 44100);
      const samples = [new Float32Array(length), new Float32Array(length)];
      return { samples, getChannelData: channel => samples[channel] };
    }
    createBufferSource() {
      return { connect() {}, start() { played.push(this.buffer.samples); } };
    }
  }
  const sound = vm.runInNewContext(`${recordings}\n${engine}\ncreateWhipSound()`, { AudioContext, atob });
  sound.unlock();
  const groups = [[0, 2], [3, 5], [6, 7]];
  for (let i = 0; i < 8; i++) {
    for (const group of groups) sound.crack(group[i % 2] / 7);
  }
  const ranges = [
    [[22.813, 22.990], [15.802, 15.990], [12.738, 12.970]],
    [[3.589, 4.115], [8.882, 9.325], [2.012, 2.480]],
    [[4.969, 5.590], [18.848, 19.352], [20.827, 21.338]],
  ];
  const peak = stereo => Math.max(...stereo.map(channel => Math.max(...channel.map(Math.abs))));
  const groupPeaks = ranges.map((entries, index) => {
    const clips = played.filter((_, i) => i % groups.length === index);
    assert.equal(clips.length, 8);
    assert.equal(new Set(clips).size, 3);
    assert.equal(new Set(clips.slice(0, 3)).size, 3);
    assert.equal(new Set(clips.slice(3, 6)).size, 3);
    assert.ok(clips.every((clip, i) => i === 0 || clip !== clips[i - 1]));
    const frameCounts = entries.map(([start, end]) => Math.round(end * 44100) - Math.round(start * 44100));
    assert.deepEqual(new Set(clips.map(clip => clip[0].length)), new Set(frameCounts));
    assert.notDeepEqual(clips[0][0], clips[0][1]);
    return Math.max(...clips.map(peak));
  });
  assert.ok(groupPeaks[0] < groupPeaks[1] && groupPeaks[1] < groupPeaks[2]);
  assert.ok(groupPeaks[2] < 0.7);
});

function cracks(player) {
  return player.seen.filter(frame => /crack at the left edge/i.test(frame.label));
}

test("the cowboy leans through the swing and spin without moving his legs", () => {
  const session = player();
  session.play();
  session.advance(85);
  session.play();
  session.advance(1300);
  assert.ok(session.seen.some(frame => /Spinning/.test(frame.label)));
  const hats = new Set();
  const spinHats = new Set();
  for (const frame of session.seen) {
    const { image, label } = frame;
    const rows = image.split("\n");
    const hat = rows[11].indexOf(String.raw`.-\__/-.`);
    assert.ok(hat >= 0);
    assert.equal(rows[13].indexOf("| >  > |"), hat - 1);
    assert.equal(rows[19].slice(-17, -13), "/  \\");
    assert.equal(rows[20].slice(-18, -12), "/    \\");
    assert.equal(rows[21].slice(-21, -8), "__/|    |\\__ ");
    if (label.includes("Spinning")) spinHats.add(hat);
    else hats.add(hat);
  }
  assert.ok(hats.size >= 3);
  assert.ok(spinHats.size >= 2);
});

test("the whip uses subcell detail while the rigid handle stays short", () => {
  const session = player();
  session.play();
  session.advance(399);
  const [crack] = cracks(session);
  const visibleCord = crack.image.split("\n").slice(6, 15).map(row => row.slice(-91, -28)).join("");
  const detail = visibleCord.match(/[\u2801-\u28ff]/g) ?? [];
  assert.ok(detail.length > 40);
  assert.ok(new Set(detail).size > 8);
  assert.ok((crack.image.match(/=/g) ?? []).length <= 5); // Includes the two belt-buckle marks.
});

test("repeated clicks defer the crack, then extend its reach and add sparks", () => {
  const single = player();
  single.play();
  single.advance(1000);
  const [ordinary] = cracks(single);
  assert.ok(ordinary);

  const combo = player();
  combo.play();
  for (let i = 0; i < 9; i++) {
    combo.advance(80);
    combo.play();
  }
  assert.equal(cracks(combo).length, 0);
  assert.match(combo.seen.at(-1).label, /Spinning/);
  combo.advance(1000);
  assert.equal(cracks(combo).length, 1);
  const [charged] = cracks(combo);
  const starColumn = frame => frame.image.split("\n")[11].indexOf("*");
  assert.ok(starColumn(charged) >= 0 && starColumn(charged) < starColumn(ordinary));
  const bits = frame => (frame.image.split("\n").map(row => row.slice(0, -79)).join("").match(/[+*.,:!]/g) ?? []).length;
  assert.ok(bits(charged) > bits(ordinary));
});

test("the seventh click reaches 150% of the current base strike", () => {
  function strike(clicks) {
    const session = player();
    session.play();
    for (let i = 1; i < clicks; i++) {
      session.advance(70);
      session.play();
    }
    session.advance(1100);
    const [crack] = cracks(session);
    const launch = session.seen.find(frame => frame.label.includes("The loop moves forward"));
    const rows = crack.image.split("\n");
    const fist = rows[14].indexOf("o");
    const tip = rows[11].indexOf("*");
    assert.ok(fist > tip && tip >= 0);
    return { reach: fist - tip, elapsed: crack.time - launch.time };
  }
  const normal = strike(1);
  const max = strike(7);
  const originalReach = 65;
  assert.ok(Math.abs(normal.reach - originalReach * 1.3) <= 0.5);
  assert.ok(Math.abs(max.reach - normal.reach * 1.5) <= 1);
  assert.deepEqual(strike(10), max);
  assert.ok(max.elapsed < normal.elapsed);
});

test("click cadence changes the spin, and a post-impact click shortens recovery", () => {
  function afterCadence(interval) {
    const session = player();
    session.play();
    session.advance(interval);
    session.play();
    session.advance(96);
    return session.seen.at(-1).image;
  }
  assert.notEqual(afterCadence(65), afterCadence(180));

  const session = player();
  session.play();
  session.advance(399);
  assert.equal(cracks(session).length, 1);
  session.play();
  session.advance(160);
  assert.match(session.seen.at(-1).label, /Spinning/);
  session.advance(800);
  assert.equal(cracks(session).length, 2);
  assert.match(session.seen.at(-1).label, /Resting stance/);
});
