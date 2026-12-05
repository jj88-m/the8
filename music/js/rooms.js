// Lesson content for the four rooms. Week 1 of each course.
const seq = (s, b = 1) => s.map(m => Array.isArray(m) ? m : [m, b]);

// ukulele chord shapes: strings G4 C4 E4 A4 (midi 67 60 64 69), frets per string
export const UKE_STRINGS = [{ n: "G", m: 67 }, { n: "C", m: 60 }, { n: "E", m: 64 }, { n: "A", m: 69 }];
export const UKE_CHORDS = {
  C: { frets: [0, 0, 0, 3], fingers: [0, 0, 0, 3], pcs: [0, 4, 7] },
  Am: { frets: [2, 0, 0, 0], fingers: [2, 0, 0, 0], pcs: [9, 0, 4] },
  F: { frets: [2, 0, 1, 0], fingers: [2, 0, 1, 0], pcs: [5, 9, 0] },
  G7: { frets: [0, 2, 1, 2], fingers: [0, 2, 1, 3], pcs: [7, 11, 2, 5] },
  G: { frets: [0, 2, 3, 2], fingers: [0, 1, 3, 2], pcs: [7, 11, 2] },
  Em: { frets: [0, 4, 3, 2], fingers: [0, 3, 2, 1], pcs: [4, 7, 11] },
  Dm: { frets: [2, 2, 1, 0], fingers: [2, 3, 1, 0], pcs: [2, 5, 9] },
  D: { frets: [2, 2, 2, 0], fingers: [1, 2, 3, 0], pcs: [2, 6, 9] },
  A: { frets: [2, 1, 0, 0], fingers: [2, 1, 0, 0], pcs: [9, 1, 4] },
  C7: { frets: [0, 0, 0, 1], fingers: [0, 0, 0, 1], pcs: [0, 4, 7, 10] }
};
const tab = (s, f) => `${s}${f}`; // e.g. "A0"

export const ROOMS = {
  piano: {
    name: "Piano", color: "#1f8a7a", inst: "piano",
    blurb: "61-key keyboard · Week 1: Meet the keyboard",
    plan: [
      { min: 5, ex: "p_warm" }, { min: 10, ex: "p_map" }, { min: 8, ex: "p_rhythm" },
      { min: 8, ex: "p_rh5" }, { min: 8, ex: "p_lh5" }, { min: 6, ex: "p_free" }
    ]
  },
  voice: {
    name: "Voice", color: "#c0504d", inst: "voice",
    blurb: "Beginner · Pop/OPM ballads and karaoke",
    plan: [
      { min: 8, ex: "v_breath" }, { min: 7, ex: "v_warm" }, { min: 4, ex: "v_range" },
      { min: 10, ex: "v_match" }, { min: 10, ex: "v_scale" }, { min: 6, ex: "v_sustain" }
    ]
  },
  uke: {
    name: "Ukulele", color: "#d08a1e", inst: "pluck",
    blurb: "Strum-and-sing + fingerstyle · Week 1",
    plan: [
      { min: 5, ex: "u_tune" }, { min: 5, ex: "u_hold" }, { min: 9, ex: "u_c_am" }, { min: 9, ex: "u_f_g7" },
      { min: 6, ex: "u_strum" }, { min: 6, ex: "u_changes" }, { min: 5, ex: "u_melody" }
    ]
  },
  drums: {
    name: "Drums", color: "#2f6fb0", inst: "drums",
    blurb: "Electronic kit · Pop/OPM and rock grooves",
    plan: [
      { min: 5, ex: "d_setup" }, { min: 6, ex: "d_pulse" }, { min: 7, ex: "d_eighths" }, { min: 7, ex: "d_ks" },
      { min: 10, ex: "d_rock" }, { min: 5, ex: "d_fill" }, { min: 5, ex: "d_free" }
    ]
  },
  violin: {
    name: "Violin", color: "#6d4fb3", inst: "bow",
    blurb: "Classical + pop/OPM melodies · Starts with setup",
    needsInstrument: true,
    plan: [
      { min: 10, ex: "vl_setup" }, { min: 5, ex: "vl_tune" }, { min: 5, ex: "vl_hold" }, { min: 8, ex: "vl_open" },
      { min: 8, ex: "vl_a" }, { min: 5, ex: "vl_scale" }, { min: 4, ex: "vl_twinkle" }
    ]
  }
};

export const EX = {
  // ---------------- PIANO ----------------
  p_warm: {
    room: "piano", kind: "guide", title: "Warm-up and posture",
    steps: [
      ["Sit centered on middle C", "Bench height so forearms are level with the keys; elbows hang loosely."],
      ["Curved fingers", "Hold an imaginary small ball. Play on the fingertips, wrists relaxed."],
      ["Finger numbers", "Say them aloud while tapping each finger on your knee: thumb 1, index 2, middle 3, ring 4, pinky 5. Both hands."],
      ["Shake out", "Let your arms hang and shake gently for 10 seconds. Any tension later: stop and repeat this."]
    ]
  },
  p_map: {
    room: "piano", kind: "free", inst: "piano", title: "Keyboard map", display: "keys", lo: 48, hi: 72,
    intro: "Find and play every C, then every D (between the two black keys), then every F (left of the three). Then play C-D-E-F-G-A-B-C slowly, naming each note aloud. The keyboard below shows what I hear.",
  },
  p_rhythm: {
    room: "piano", kind: "sequence", inst: "piano", title: "Rhythm on middle C", display: "keys", lo: 48, hi: 72, bpm: 66,
    intro: "Play middle C with your right thumb: four quarter notes, two half notes, then one whole note. Count 1-2-3-4 aloud and hold each note for its full length.",
    notes: seq([[60, 1], [60, 1], [60, 1], [60, 1], [60, 2], [60, 2], [60, 4]]), labels: ["♩", "♩", "♩", "♩", "𝅗𝅥", "𝅗𝅥", "𝅝"], pc: true
  },
  p_rh5: {
    room: "piano", kind: "sequence", inst: "piano", title: "Five-finger exercise · right hand", display: "keys", lo: 48, hi: 72, bpm: 72,
    intro: "Right thumb on middle C, fingers on D, E, F and G. Play up and back down, one note per beat, then hold the last C for four beats.",
    notes: seq([60, 62, 64, 65, 67, 65, 64, 62, [60, 4]]), labels: ["1", "2", "3", "4", "5", "4", "3", "2", "1"], pc: true
  },
  p_lh5: {
    room: "piano", kind: "sequence", inst: "piano", title: "Five-finger exercise · left hand", display: "keys", lo: 43, hi: 67, bpm: 72,
    intro: "Left pinky on the C below middle C, fingers 4, 3, 2 and 1 on D, E, F and G. Same pattern: up, back down, hold the last C.",
    notes: seq([48, 50, 52, 53, 55, 53, 52, 50, [48, 4]]), labels: ["5", "4", "3", "2", "1", "2", "3", "4", "5"], pc: true
  },
  p_ode: {
    room: "piano", kind: "sequence", inst: "piano", title: "Ode to Joy · right hand (Week 2 preview)", display: "keys", lo: 48, hi: 72, bpm: 80,
    intro: "Right thumb on middle C. Play the opening of Ode to Joy, one note per beat; the last three notes are dotted quarter, eighth, half.",
    notes: seq([64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, [64, 1.5], [62, 0.5], [62, 2]]),
    labels: ["3", "3", "4", "5", "5", "4", "3", "2", "1", "1", "2", "3", "3", "2", "2"], pc: true
  },
  p_free: {
    room: "piano", kind: "free", inst: "piano", title: "Free play and record", display: "keys", lo: 43, hi: 79,
    intro: "Play anything from this week: the five-finger exercise with each hand, or try Ode to Joy. I'll record it so you can send it to me."
  },

  // ---------------- VOICE ----------------
  v_breath: {
    room: "voice", kind: "guide", title: "Posture and breathing",
    steps: [
      ["Singer's posture", "Stand tall, feet hip-width, knees soft, shoulders down and back, chin level. Phone at eye level."],
      ["Belly breath", "Hand on your belly. Breathe in through the nose for 4 counts so the belly (not the shoulders) moves out."],
      ["4 in, 4 hold, 8 out on 'sss'", "Exhale slowly on a hiss for 8 counts. Repeat 5 times. Next week we go to 12 counts."],
      ["Jaw and face release", "Massage the jaw hinge, yawn-sigh gently from high to low 3 times."]
    ], timer: 60
  },
  v_warm: {
    room: "voice", kind: "free", inst: "voice", title: "Lip trills and sirens", display: "trace", lo: 40, hi: 79,
    intro: "Do lip trills (a relaxed 'brr' like a motorboat) gliding up and down for one minute, then gentle 'ng' sirens from low to high and back. Watch your pitch line: aim for smooth curves with no jumps or breaks."
  },
  v_range: {
    room: "voice", kind: "range", title: "Find your range",
    intro: "First, slide down on 'ah' to the lowest note you can sing comfortably and hold it. Then slide up to the highest comfortable note, no straining or shouting. I'll measure both and work out your voice type."
  },
  v_match: {
    room: "voice", kind: "match", title: "Pitch matching", rounds: 6,
    intro: "I'll play a note. Listen, then sing it back on 'ah' and hold it steady until the bar ends. Watch the line: stay on the target."
  },
  v_scale: {
    room: "voice", kind: "scale5", title: "Five-note scale: do-re-mi-fa-sol", reps: 4,
    intro: "Listen to the five-note pattern, then sing it back on 'mah' as the dots light up: do re mi fa sol fa mi re do. Each round moves up a half step."
  },
  v_sustain: {
    room: "voice", kind: "sustain", inst: "voice", title: "Long tone",
    intro: "Take a belly breath and sing the note on 'ah' as long as you comfortably can, nice and steady. Stop before you run out of air."
  },
  v_song: {
    room: "voice", kind: "free", inst: "voice", title: "Song practice (free sing)", display: "trace", lo: 40, hi: 79,
    intro: "Sing a verse of a song you love, karaoke-style, with or without the track. I'll draw your pitch line, record you, and comment on steadiness."
  },

  // ---------------- UKULELE ----------------
  u_tune: {
    room: "uke", kind: "tuner", title: "Tune your ukulele", strings: UKE_STRINGS.map(s => ({ name: s.n, m: s.m })), inst: "pluck",
    intro: "Standard tuning is G C E A. Pluck one string at a time and turn its peg until the needle is centered and green."
  },
  u_hold: {
    room: "uke", kind: "guide", title: "Holding and strumming",
    steps: [
      ["Hold", "Body against your chest, neck pointing up to the left at about 15°. Right forearm holds it gently against you."],
      ["Fretting hand", "Thumb behind the neck, fingertips pressing just behind the metal fret, not on it."],
      ["Strum", "Strum with the nail side of your index finger, from the wrist, over where the neck meets the body."],
      ["Down strums", "Down strums on every beat, count 1-2-3-4. Keep your wrist loose, like shaking water off your hand."]
    ]
  },
  u_c_am: {
    room: "uke", kind: "chord", set: "uke", title: "Chords C and Am", chords: ["C", "Am", "C", "Am"],
    intro: "Form the chord shown, strum once and let it ring. I'll check that all four strings sound clearly."
  },
  u_f_g7: {
    room: "uke", kind: "chord", title: "Chords F and G7", chords: ["F", "G7", "F", "G7"],
    intro: "F uses two fingers, G7 uses three. Form the shape, strum once, let it ring. Press with fingertips so no string buzzes."
  },
  u_strum: {
    room: "uke", kind: "strum", title: "Steady down strums on C", chord: "C", bars: 4, bpm: 70,
    intro: "Hold C. After the count-in, strum down on every beat for four bars, right with the click."
  },
  u_changes: {
    room: "uke", kind: "changes", title: "Chord changes: C – Am – F – G7", prog: ["C", "Am", "F", "G7", "C", "Am", "F", "G7"], bpm: 60,
    intro: "Four down strums on each chord, then change. Move your fingers on beat 4 so the new chord is ready on beat 1. This progression is behind many pop and OPM songs."
  },
  u_melody: {
    room: "uke", kind: "sequence", inst: "pluck", title: "Fingerstyle: Twinkle Twinkle", display: "tab", bpm: 72,
    intro: "Pluck with your thumb, one note per beat. The tab shows string and fret: A0 is the open A string, E1 is the E string at fret 1.",
    notes: seq([60, 60, 67, 67, 69, 69, [67, 2], 65, 65, 64, 64, 62, 62, [60, 2]]),
    labels: ["C0", "C0", "G0", "G0", "A0", "A0", "G0", "E1", "E1", "E0", "E0", "C2", "C2", "C0"], pc: false
  },

  // ---------------- VIOLIN ----------------
  vl_setup: {
    room: "violin", kind: "guide", title: "Getting a violin and setting up",
    steps: [
      ["Size", "Adults play a full-size 4/4 violin. Try it if you can: arm extended, your palm should cup the scroll comfortably."],
      ["Outfit", "A beginner 'outfit' includes violin, bow and case. Ask for it to be set up (bridge, strings, pegs that hold) before you take it home."],
      ["Essentials", "Rosin, a shoulder rest, a spare set of strings, a soft cloth. Use this app's tuner instead of buying one."],
      ["First day", "Tighten the bow hair until a pencil just fits between hair and stick at the middle. Rosin it with 10 slow strokes. Loosen the bow after every practice."]
    ]
  },
  vl_tune: {
    room: "violin", kind: "tuner", title: "Tune your violin", inst: "bow",
    strings: [{ name: "G", m: 55 }, { name: "D", m: 62 }, { name: "A", m: 69 }, { name: "E", m: 76 }],
    intro: "Strings are G D A E. Use the fine tuners for small changes. Bow or pluck each string until the needle is centered."
  },
  vl_hold: {
    room: "violin", kind: "guide", title: "Holding the violin and bow",
    steps: [
      ["Violin", "Rest it on your left collarbone with the shoulder rest, jaw on the chin rest. Head weight holds it; no squeezing."],
      ["Bow hold", "Bent thumb against the frog, fingers draped over the stick, pinky curved on top. Relaxed, like holding a small bird."],
      ["Bow path", "Bow halfway between the bridge and the fingerboard, straight across the string, parallel to the bridge."],
      ["Check in a mirror", "Watch that the bow stays parallel to the bridge on whole down-bows and up-bows."]
    ]
  },
  vl_open: {
    room: "violin", kind: "sustain", inst: "bow", title: "Open-string long bows", target: 69, bow: true,
    intro: "On the open A string, play a slow, whole-bow down-bow and up-bow, four counts each. I'll check that the sound stays even and steady."
  },
  vl_a: {
    room: "violin", kind: "sequence", inst: "bow", title: "A-string finger pattern", display: "trace", bpm: 60, cents: true,
    intro: "On the A string: open A, then fingers 1, 2 and 3 (B, C-sharp, D), and back down. Fingers 2 and 3 touch each other. I'll check your intonation.",
    notes: seq([69, 71, 73, 74, 73, 71, [69, 2]]), labels: ["0", "1", "2", "3", "2", "1", "0"], pc: true
  },
  vl_scale: {
    room: "violin", kind: "sequence", inst: "bow", title: "D major scale, one octave", display: "trace", bpm: 60, cents: true,
    intro: "D string 0-1-2-3, then A string 0-1-2-3, and back down. Keep fingers 2 and 3 close together on both strings.",
    notes: seq([62, 64, 66, 67, 69, 71, 73, [74, 2], 73, 71, 69, 67, 66, 64, [62, 2]]),
    labels: ["D0", "D1", "D2", "D3", "A0", "A1", "A2", "A3", "A2", "A1", "A0", "D3", "D2", "D1", "D0"], pc: true
  },
  vl_twinkle: {
    room: "violin", kind: "sequence", inst: "bow", title: "Twinkle Twinkle in A", display: "trace", bpm: 66, cents: true,
    intro: "Your first violin melody: A A E E F-sharp F-sharp E, then D D C-sharp C-sharp B B A.",
    notes: seq([69, 69, 76, 76, 78, 78, [76, 2], 74, 74, 73, 73, 71, 71, [69, 2]]),
    labels: ["A0", "A0", "E0", "E0", "E1", "E1", "E0", "A3", "A3", "A2", "A2", "A1", "A1", "A0"], pc: true
  },
  vl_ode: {
    room: "violin", kind: "sequence", inst: "bow", title: "Ode to Joy in D", display: "trace", bpm: 72, cents: true,
    intro: "Ode to Joy on the D and A strings.",
    notes: seq([66, 66, 67, 69, 69, 67, 66, 64, 62, 62, 64, 66, [66, 1.5], [64, 0.5], [64, 2]]),
    labels: ["D2", "D2", "D3", "A0", "A0", "D3", "D2", "D1", "D0", "D0", "D1", "D2", "D2", "D1", "D1"], pc: true
  }
};
// extra (not in daily plan) exercises listed under "More"
// ---------------- DRUMS ----------------
const ROCK = [[0, "KH"], [0.5, "H"], [1, "SH"], [1.5, "H"], [2, "KH"], [2.5, "H"], [3, "SH"], [3.5, "H"]];
Object.assign(EX, {
  d_setup: {
    room: "drums", kind: "guide", title: "Kit setup, grip and posture",
    steps: [
      ["Throne height", "Sit so your thighs slope slightly down toward the pedals. Sit tall, relaxed shoulders."],
      ["Kit layout", "Snare between your knees, hi-hat on the left (left foot on its pedal), kick pedal under the right foot. Set the module to a basic rock kit."],
      ["Sound for listening", "For full feedback, play through the kit's speaker or amp, not headphones, with the phone a metre away."],
      ["Matched grip", "Hold each stick a third of the way up, between thumb and the first joint of the index finger. Other fingers wrap loosely. Let the stick bounce."],
      ["Stroke", "Start the stick high, let it fall with the wrist, and let it rebound back up. Don't bury the stick in the pad."]
    ]
  },
  d_pulse: {
    room: "drums", kind: "groove", title: "Quarter notes on the snare", bpm: 80, bars: [[[0, "S"], [1, "S"], [2, "S"], [3, "S"]]], repeat: 4, sticking: "RRRR",
    intro: "Right hand only, one snare hit on every click for four bars. Let the stick rebound and land exactly with the click."
  },
  d_eighths: {
    room: "drums", kind: "groove", title: "Eighth notes, alternating", bpm: 72, bars: [[[0, "S"], [0.5, "S"], [1, "S"], [1.5, "S"], [2, "S"], [2.5, "S"], [3, "S"], [3.5, "S"]]], repeat: 4, sticking: "RLRLRLRL",
    intro: "Alternate right and left: two even hits per click. Count one-and-two-and-three-and-four-and. Make both hands equally loud."
  },
  d_ks: {
    room: "drums", kind: "groove", title: "Kick and snare", bpm: 72, bars: [[[0, "K"], [1, "S"], [2, "K"], [3, "S"]]], repeat: 4,
    intro: "Right foot plays the kick on beats one and three, a hand plays the snare on two and four. This back-and-forth is the heartbeat of pop and rock."
  },
  d_rock: {
    room: "drums", kind: "groove", title: "Your first rock beat", bpm: 70, bars: [ROCK], repeat: 4,
    intro: "Right hand plays eighth notes on the hi-hat. Add the kick on one and three, and the left hand on the snare on two and four. Start slow and keep the hi-hat steady."
  },
  d_fill: {
    room: "drums", kind: "groove", title: "Rock beat with a fill", bpm: 70,
    bars: [ROCK, ROCK, ROCK, [[0, "S"], [0.5, "S"], [1, "S"], [1.5, "S"], [2, "S"], [2.5, "S"], [3, "S"], [3.5, "S"]]], repeat: 1,
    intro: "Three bars of the rock beat, then a fill: eight eighth notes on the snare, alternating hands. Then I'd normally crash on one. Keep the fill in time; don't rush it."
  },
  d_pop: {
    room: "drums", kind: "groove", title: "Pop ballad groove (bonus)", bpm: 68,
    bars: [[[0, "KH"], [0.5, "H"], [1, "SH"], [1.5, "H"], [2, "KH"], [2.5, "KH"], [3, "SH"], [3.5, "H"]]], repeat: 4,
    intro: "A slow ballad feel used in many OPM songs: like the rock beat, with an extra kick on the 'and' of three."
  },
  d_free: {
    room: "drums", kind: "free", inst: "drums", title: "Free groove and tempo check",
    intro: "Play any groove from today for about a minute, without the click. I'll measure your tempo and tell you whether you sped up or slowed down."
  }
});
export const EXTRA = { piano: ["p_ode"], voice: ["v_song"], uke: [], drums: ["d_pop"], violin: ["vl_ode"] };

// ================= GUITAR =================
export const CHORDSETS = {
  uke: { strings: UKE_STRINGS, chords: UKE_CHORDS },
  guitar: {
    strings: [{ n: "E", m: 40 }, { n: "A", m: 45 }, { n: "D", m: 50 }, { n: "G", m: 55 }, { n: "B", m: 59 }, { n: "e", m: 64 }],
    chords: {
      Em: { frets: [0, 2, 2, 0, 0, 0], fingers: [0, 2, 3, 0, 0, 0], pcs: [4, 7, 11] },
      C: { frets: [-1, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0], pcs: [0, 4, 7] },
      G: { frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3], pcs: [7, 11, 2] },
      D: { frets: [-1, -1, 0, 2, 3, 2], fingers: [0, 0, 0, 1, 3, 2], pcs: [2, 6, 9] },
      Am: { frets: [-1, 0, 2, 2, 1, 0], fingers: [0, 0, 2, 3, 1, 0], pcs: [9, 0, 4] },
      A: { frets: [-1, 0, 2, 2, 2, 0], fingers: [0, 0, 1, 2, 3, 0], pcs: [9, 1, 4] }
    }
  }
};
ROOMS.guitar = {
  name: "Guitar", color: "#8a5a2b", inst: "pluck", blurb: "Acoustic · Strum-and-sing pop/OPM, then fingerstyle", needsInstrument: true, defaultHas: true
};
Object.assign(EX, {
  g_hold: {
    room: "guitar", kind: "guide", title: "Holding the guitar and both hands",
    steps: [
      ["Sitting position", "Guitar waist on your right thigh, body against your chest, neck pointing slightly upward. Sit tall."],
      ["Fretting hand (left)", "Thumb behind the neck, around the middle. Fingertips press just behind the fret wire, knuckles arched so each finger touches only its own string."],
      ["Finger numbers", "Index 1, middle 2, ring 3, pinky 4. Unlike piano, the thumb is not 1; chord charts use these numbers."],
      ["Strumming hand (right)", "Strum over the sound hole from the wrist with a medium pick or your thumb. Loose wrist, like shaking water off your hand."],
      ["Fingertip care", "Practise in short sessions at first. Sore fingertips are normal for 2–3 weeks; stop if anything feels sharp."]
    ]
  },
  g_tune: {
    room: "guitar", kind: "tuner", title: "Tune your guitar", inst: "pluck",
    strings: [{ name: "E", m: 40 }, { name: "A", m: 45 }, { name: "D", m: 50 }, { name: "G", m: 55 }, { name: "B", m: 59 }, { name: "e", m: 64 }],
    intro: "Standard tuning from the thickest string: E A D G B E. Pluck one string at a time and turn its peg until the needle is centered."
  },
  g_strum: {
    room: "guitar", kind: "strum", set: "guitar", title: "Steady down strums on Em", chord: "Em", bars: 4, bpm: 70,
    intro: "E minor uses two fingers: 2 and 3 on the second fret of the A and D strings. Strum all six strings down on every beat for four bars."
  },
  g_chords: {
    room: "guitar", kind: "chord", set: "guitar", title: "First chords: Em, C, G, D", chords: ["Em", "C", "G", "D"],
    intro: "Form each chord, strum once and let it ring. I'll check every string. An x means don't play that string."
  },
  g_changes: {
    room: "guitar", kind: "changes", set: "guitar", title: "The four chords: G – D – Em – C", prog: ["G", "D", "Em", "C", "G", "D", "Em", "C"], bpm: 60,
    intro: "Four down strums per chord. G, D, E minor, C is the same progression as C, G, A minor, F on piano and ukulele, just in a different key. It's behind countless pop and OPM songs."
  }
});
EX.d_map = {
  room: "drums", kind: "groove", title: "Know your kit", bpm: 66, bars: [[[0, "K"], [1, "S"], [2, "H"], [3, "H"]]], repeat: 4,
  intro: "One sound per beat: kick on one, snare on two, closed hi-hat on three and four. I'll check that each pad sounds when it should."
};

// ================= SHARED UNITS =================
export const ORDER = ["piano", "drums", "guitar", "uke", "violin", "voice"];
export const UNITS = [
  {
    title: "Posture and hands", goal: "A relaxed, balanced body and the right hand shape before any sound.",
    ex: { piano: ["p_warm"], drums: ["d_setup"], guitar: ["g_hold"], uke: ["u_hold"], violin: ["vl_setup", "vl_hold"], voice: ["v_breath"] },
    aspects: ["Body", "Main hand", "Other hand / feet", "Relaxation cue", "Finger names"],
    rows: {
      piano: ["Sit centered on middle C, forearms level with the keys", "Curved fingers, as if holding a ball; play on the fingertips", "Both hands do the same job; right foot on the sustain pedal later", "Loose wrists; shake out when tense", "Thumb = 1 … pinky = 5"],
      drums: ["Throne high enough that thighs slope slightly down; sit tall", "Matched grip: stick pivots between thumb and index finger", "Right foot kick, left foot hi-hat pedal", "Let the stick rebound; never squeeze", "R and L (sticking), not numbers"],
      guitar: ["Guitar waist on right thigh, body against chest", "Fretting: thumb behind the neck, fingertips just behind the fret", "Strumming from the wrist over the sound hole", "Press only as hard as needed for a clear note", "Index = 1 … pinky = 4; thumb = T"],
      uke: ["Held against the chest by the right forearm, neck up ~15°", "Fretting like guitar, on a smaller neck", "Strum with the index-finger nail where neck meets body", "Wrist loose, like shaking water off", "Index = 1 … pinky = 4"],
      violin: ["On the left collarbone, jaw on the chin rest", "Left hand frame: fingers drop from above onto the string", "Bow hold: bent thumb, curved pinky on top of the stick", "Head weight holds the violin; no squeezing", "Index = 1 … pinky = 4; open string = 0"],
      voice: ["Stand tall, feet hip-width, knees soft", "Your 'instrument' is breath: low belly breathing", "Shoulders stay down when you breathe in", "Loose jaw and throat; yawn-sigh to release", "Notes named do-re-mi-fa-sol"]
    },
    common: "Every instrument rewards a balanced body that's held up by the skeleton, not by tense muscles. Curved fingers (piano, guitar, ukulele, violin) and a loose stick pivot (drums) both let gravity and rebound do the work.",
    differ: "Watch the finger numbers: on piano the thumb is 1, so 'finger 3' is the middle finger. On guitar, ukulele and violin the index is 1, so 'finger 3' is the ring finger."
  },
  {
    title: "Tuning and the note map", goal: "Know where the notes (or drums) are, and get in tune.",
    ex: { piano: ["p_map"], drums: ["d_map"], guitar: ["g_tune"], uke: ["u_tune"], violin: ["vl_tune"], voice: ["v_range"] },
    aspects: ["How it's tuned", "The map", "Where middle C is", "Half step = …"],
    rows: {
      piano: ["Always in tune; nothing to adjust", "Black keys in groups of 2 and 3; C sits left of every 2", "The third C from the left on 61 keys (C4)", "The very next key, white or black"],
      drums: ["No pitches; an e-kit needs no tuning", "Kick (foot), snare (centre), hi-hat (left), toms and cymbals around", "No notes, but the snare is your 'home'", "Not applicable"],
      guitar: ["Pegs; standard E A D G B E (low to high)", "Strings are 5 notes apart (B to E is 4); each fret is a half step", "B string, fret 1 (C4)", "One fret"],
      uke: ["Pegs; G C E A, with the G tuned high", "Like the top four guitar strings moved up 5 frets", "The open C string is middle C (C4)", "One fret"],
      violin: ["Pegs and fine tuners; G D A E, five notes apart", "No frets: your ear places the fingers", "G string, third finger (C4)", "Fingers touching each other (e.g., 2 next to 3)"],
      voice: ["Your ear and breath tune you", "Your range: lowest to highest comfortable note", "Comfortable for most voices; men sing written notes an octave lower", "Smallest step you can sing: 'mi' to 'fa'"]
    },
    common: "All pitched instruments share the same 12 note names and the same tuning note: A = 440 Hz. That's the open A string on violin and ukulele, the A above middle C on piano, and fret 5 on the guitar's high E string.",
    differ: "Piano and drums never need tuning. Strings drift every day, so tune before every session. The voice tunes by listening, which is why pitch-matching is its 'tuning' exercise."
  },
  {
    title: "Steady pulse", goal: "Count and stay with a steady beat; make long and short sounds even.",
    ex: { piano: ["p_rhythm"], drums: ["d_pulse", "d_eighths"], guitar: ["g_strum"], uke: ["u_strum"], violin: ["vl_open"], voice: ["v_sustain"] },
    aspects: ["The exercise", "Short sounds", "Long sounds", "Common mistake"],
    rows: {
      piano: ["Quarter, half and whole notes on middle C", "A quarter note: press and release on time", "Hold the key down for the full count", "Releasing long notes early"],
      drums: ["Quarter notes, then alternating eighth notes", "Every hit is short", "Hi-hat open or a crash rings longer", "Rushing; one hand louder than the other"],
      guitar: ["Down strums on E minor, one per beat", "Strum, then lightly mute with the palm", "Let the strings ring", "Strumming from the elbow instead of the wrist"],
      uke: ["Down strums on C, one per beat", "Strum and mute with the fretting fingers", "Let it ring", "Stopping the hand when changing chords"],
      violin: ["Open-string long bows, four counts each", "Short bows near the middle", "Whole bow at an even speed and weight", "Bow drifting toward the fingerboard"],
      voice: ["Long tones on 'ah'", "Short 'ta' or 'ha' on the beat", "A steady breath stream", "Pitch drooping as air runs out"]
    },
    common: "Counting is identical everywhere: 1-2-3-4, and 1-and-2-and for eighths. A bow stroke and a breath are both 'long notes' that need even speed. A strum and a stick hit are 'short notes' that need exact placement.",
    differ: "On piano and guitar a note fades by itself. On violin and voice it lasts only as long as you keep the bow or breath moving. Drums are all about where the attack lands."
  },
  {
    title: "First patterns", goal: "Your first real building blocks: scales, chords and grooves.",
    ex: { piano: ["p_rh5", "p_lh5"], drums: ["d_ks", "d_rock"], guitar: ["g_chords"], uke: ["u_c_am", "u_f_g7"], violin: ["vl_a", "vl_scale"], voice: ["v_match", "v_scale"] },
    aspects: ["Pattern", "What it builds", "Links to other rooms"],
    rows: {
      piano: ["Five-finger C position: C D E F G", "Finger independence, reading by step", "C-D-E-F-G = do-re-mi-fa-sol in Voice"],
      drums: ["Kick-snare, then the rock beat", "Limb independence: hands and feet doing different jobs", "Kick on 1 and 3, snare on 2 and 4: the same beats you strum on guitar and ukulele"],
      guitar: ["First chords: Em, C, G, D", "Clean fretting, quick finger placement", "Guitar C = C, E, G: the same three notes as piano fingers 1-3-5"],
      uke: ["Chords C, Am, F, G7", "Chord shapes and changes", "Ukulele C = C, E, G, like guitar and piano; Am = A, C, E on all three"],
      violin: ["A-string pattern 0-1-2-3, then the D major scale", "Intonation: placing fingers by ear", "Violin D scale = piano D to D using two black keys, F♯ and C♯"],
      voice: ["Pitch matching and do-re-mi-fa-sol", "Hearing and producing exact pitches", "Sing what you play: hum the piano five-finger pattern"]
    },
    common: "Most of music is built from scales (notes in a row) and chords (notes stacked together). The C major chord, C-E-G, is the same three notes on piano, guitar and ukulele, just arranged differently under your fingers.",
    differ: "Piano and violin build skill note by note. Guitar and ukulele start with chord shapes. Drums build coordination between four limbs. Voice builds the ear that guides all of them."
  },
  {
    title: "First songs", goal: "Put it together: a melody or groove you can play from start to finish.",
    ex: { piano: ["p_ode", "p_free"], drums: ["d_fill", "d_pop", "d_free"], guitar: ["g_changes"], uke: ["u_changes", "u_melody"], violin: ["vl_twinkle", "vl_ode"], voice: ["v_warm", "v_song"] },
    aspects: ["Piece", "Key", "Shared with"],
    rows: {
      piano: ["Ode to Joy (right hand)", "C major", "Violin plays the same melody in D"],
      drums: ["Rock beat + fill; pop ballad groove", "None: grooves fit any key", "Play the groove while you sing or strum the four chords"],
      guitar: ["The four chords: G – D – Em – C", "G major", "Same progression as ukulele C – G – Am – F, in another key"],
      uke: ["C – Am – F – G7 changes; Twinkle fingerstyle", "C major", "Twinkle is the same tune violin plays in A"],
      violin: ["Twinkle in A; Ode to Joy in D", "A and D major", "Same melodies as ukulele and piano"],
      voice: ["Sirens, then a verse of your song", "Your key, set by your range", "Sing over your own guitar, ukulele or piano chords"]
    },
    common: "The same songs travel between instruments: Ode to Joy on piano and violin, Twinkle on ukulele and violin, and the four-chord progression (I–V–vi–IV) on piano, guitar and ukulele. Learn a song once by ear, then try it on another instrument.",
    differ: "Changing key moves a song higher or lower. On guitar and ukulele that means new chord shapes; on piano and violin, new fingerings; for your voice, it's how you make a song comfortable to sing."
  }
];

export const XREF = {
  instruments: ["piano", "guitar", "uke", "violin", "drums", "voice"],
  rows: [
    ["'Finger 1' means", ["Thumb", "Index (fretting hand)", "Index", "Index", "R / L instead", "–"]],
    ["Middle C (C4)", ["3rd C from the left on 61 keys", "B string, fret 1", "Open C string", "G string, 3rd finger", "–", "Comfortable for most voices"]],
    ["A = 440 Hz", ["A just above middle C", "High e string, fret 5", "Open A string", "Open A string", "–", "Reference pitch for tuning"]],
    ["C major chord (C-E-G)", ["Fingers 1-3-5 in C position", "C shape: x-3-2-0-1-0", "C shape: 0-0-0-3", "Double stops later", "–", "Sing do-mi-sol"]],
    ["A half step", ["Next key, white or black", "One fret", "One fret", "Fingers touching", "–", "'mi' to 'fa'"]],
    ["I–V–vi–IV (the four chords)", ["C – G – Am – F", "G – D – Em – C", "C – G – Am – F", "Melody over it", "Rock/ballad groove", "Sing the melody"]],
    ["Long note", ["Hold the key", "Let it ring", "Let it ring", "Whole bow, even speed", "Open hi-hat, crash", "Steady breath"]],
    ["Relaxation cue", ["Curved, loose fingers", "Press just enough", "Loose strumming wrist", "Head weight, no squeeze", "Let the stick rebound", "Loose jaw"]],
    ["Count", ["1-2-3-4 / 1-and", "Strum on every beat", "Strum on every beat", "Four counts per bow", "Hi-hat on 1-and", "Breathe on 4"]]
  ]
};
Object.assign(EX, {
  g_free: { room: "guitar", kind: "free", inst: "pluck", title: "Free practice and record", display: "trace", lo: 38, hi: 80, intro: "Play anything from your guitar units so far: chords, strumming or single notes. I'll listen, record it, and you can send it to me." },
  u_free: { room: "uke", kind: "free", inst: "pluck", title: "Free practice and record", display: "trace", lo: 58, hi: 84, intro: "Play anything from your ukulele units so far. I'll listen and record it so you can send it to me." },
  vl_free: { room: "violin", kind: "free", inst: "bow", title: "Free practice and record", display: "trace", lo: 53, hi: 88, intro: "Play anything from your violin units so far. I'll draw your pitch line so you can see your intonation, and record it." }
});
export const FREE = { piano: "p_free", drums: "d_free", guitar: "g_free", uke: "u_free", violin: "vl_free", voice: "v_song" };
