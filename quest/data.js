/* Life Quest — game data. Everything here is editable in the app; this is the starting world. */
window.GAME = (() => {
  const STATS = {
    STR: { n: 'Strength', c: '#e5484d', ic: '⚔', d: 'Workouts in The 8, move-ladder levels and the heaviest load lifted.' },
    INT: { n: 'Intelligence', c: '#3e9bff', ic: '✦', d: 'Chapters read or listened to, flashcards, mock exams, Obsidian notes, AI-engineer modules.' },
    DEX: { n: 'Dexterity', c: '#2fd3c0', ic: '✋', d: 'Suture pad, lap box, knot drills and instrument practice (piano, guitar, ukulele, drums, violin).' },
    AGI: { n: 'Agility', c: '#46c46b', ic: '➶', d: 'Whole-body speed: jump rope, ladder footwork, sprints, reaction-time test.' },
    CHA: { n: 'Charisma', c: '#d65db1', ic: '♛', d: 'Body ratios (chest, arms, waist) plus teaching, talks, singing, YouTube and family time.' },
    VIT: { n: 'Vitality', c: '#f08c2e', ic: '❤', d: 'Sleep, steps, protein and water — pulled from The 8 each day.' },
    WIS: { n: 'Wisdom', c: '#9d7bff', ic: '☯', d: 'Journal reflections, weekly raid reviews and quest debriefs.' },
    LUK: { n: 'Luck', c: '#f2c94c', ic: '☘', d: 'Daily fortune, streaks and loot drops.' },
  };
  const ORDER = Object.keys(STATS);

  /* Quick-log actions: xp per unit. g = gold. cat = Train tab group. */
  const ACTIONS = [
    // INT
    { id: 'read', cat: 'Study', n: 'Chapter read', xp: { INT: 30 }, book: true, how: 'read' },
    { id: 'listen', cat: 'Study', n: 'Chapter listened to', xp: { INT: 20 }, book: true, how: 'listen' },
    { id: 'cards', tm: 15, cat: 'Study', n: 'Flashcard session (≥15 min)', xp: { INT: 8 } },
    { id: 'obsidian', tm: 10, cat: 'Study', n: 'Obsidian Study Brain note', xp: { INT: 5, WIS: 2 } },
    { id: 'paper', tm: 15, cat: 'Study', n: 'Journal article / guideline read', xp: { INT: 12 } },
    { id: 'ai', tm: 30, cat: 'Study', n: 'AI-engineer course module', xp: { INT: 25 } },
    { id: 'aicode', tm: 30, cat: 'Study', n: 'Capstone build session (OB-GYN LLM)', xp: { INT: 15, WIS: 3 } },
    // DEX
    { id: 'suture', tm: 15, cat: 'Surgeon’s hands', n: 'Suture pad drill (15 min)', xp: { DEX: 15 } },
    { id: 'knots', tm: 10, cat: 'Surgeon’s hands', n: 'Knot-tying drill (one- and two-hand ties)', xp: { DEX: 12 } },
    { id: 'lapbox', tm: 20, cat: 'Surgeon’s hands', n: 'Lap box session (peg transfer, cutting, knots)', xp: { DEX: 18, AGI: 2 } },
    { id: 'nondom', tm: 10, cat: 'Surgeon’s hands', n: 'Non-dominant hand drill (needle holder, chopsticks)', xp: { DEX: 10 } },
    { id: 'surgery', cat: 'Surgeon’s hands', n: 'Real surgery performed', xp: { DEX: 10, WIS: 3 }, g: 20 },
    // music → DEX (+CHA for voice/performing)
    { id: 'piano', cat: 'Bard', n: 'Piano practice (per 10 min)', xp: { DEX: 6 }, min: 10 },
    { id: 'guitar', cat: 'Bard', n: 'Guitar practice (per 10 min)', xp: { DEX: 6 }, min: 10 },
    { id: 'uke', cat: 'Bard', n: 'Ukulele practice (per 10 min)', xp: { DEX: 6 }, min: 10 },
    { id: 'drums', cat: 'Bard', n: 'Drum practice (per 10 min)', xp: { DEX: 5, AGI: 2 }, min: 10 },
    { id: 'violin', cat: 'Bard', n: 'Violin practice (per 10 min)', xp: { DEX: 7 }, min: 10 },
    { id: 'voice', cat: 'Bard', n: 'Voice practice (per 10 min)', xp: { CHA: 4, VIT: 1 }, min: 10 },
    { id: 'perform', cat: 'Bard', n: 'Played or sang for someone', xp: { CHA: 15, DEX: 5 } },
    // AGI
    { id: 'rope', tm: 10, cat: 'Agility', n: 'Jump rope (10 min)', xp: { AGI: 12, VIT: 2 } },
    { id: 'ladder', tm: 15, cat: 'Agility', n: 'Agility ladder / cone footwork (15 min)', xp: { AGI: 15 } },
    { id: 'sprint', tm: 15, cat: 'Agility', n: 'Sprints or shuttle runs', xp: { AGI: 15, STR: 3 } },
    { id: 'balance', tm: 10, cat: 'Agility', n: 'Balance / single-leg work', xp: { AGI: 8 } },
    { id: 'sport', tm: 30, cat: 'Agility', n: 'Sport (badminton, basketball, swim…)', xp: { AGI: 15, VIT: 3 } },
    // STR (manual, when not from The 8)
    { id: 'lift', tm: 30, cat: 'Strength', n: 'Workout outside The 8', xp: { STR: 25, VIT: 3 } },
    { id: 'rig', tm: 30, cat: 'Strength', n: 'Session on the backyard rig', xp: { STR: 20 } },
    // CHA
    { id: 'teach', cat: 'Charisma', n: 'Taught residents / interns', xp: { CHA: 15, INT: 3 } },
    { id: 'talk', cat: 'Charisma', n: 'Lecture or talk given', xp: { CHA: 40, INT: 10 } },
    { id: 'praise', cat: 'Charisma', n: 'Patient or colleague thanked you', xp: { CHA: 10 } },
    { id: 'yt', cat: 'Charisma', n: 'YouTube video published', xp: { CHA: 30, INT: 5 }, g: 10 },
    { id: 'network', cat: 'Charisma', n: 'Met a consultant / SGOP fellow', xp: { CHA: 15, WIS: 3 } },
    { id: 'groom', cat: 'Charisma', n: 'Haircut / grooming / new clothes', xp: { CHA: 5 } },
    // Family
    { id: 'date', cat: 'Family', n: 'Date with your spouse', xp: { CHA: 15, WIS: 5, VIT: 2, LUK: 2 }, fam: 1, fm: 120, notimer: 1 },
    { id: 'spouse', cat: 'Family', n: 'Quality time with your spouse — talk, walk, movie (per 10 min)', xp: { CHA: 2, WIS: 2 }, min: 10, fam: 1, notimer: 1 },
    { id: 'child', cat: 'Family', n: 'Play time with your child (per 10 min)', xp: { CHA: 2, WIS: 2, VIT: 1 }, min: 10, fam: 1, notimer: 1 },
    { id: 'meal', cat: 'Family', n: 'Family meal together, phones down', xp: { CHA: 5, WIS: 3, VIT: 2 }, fam: 1, fm: 30, notimer: 1 },
    { id: 'bedtime', cat: 'Family', n: 'Bedtime routine or story with your child', xp: { CHA: 4, WIS: 4 }, fam: 1, fm: 20, notimer: 1 },
    { id: 'outing', cat: 'Family', n: 'Family outing or trip', xp: { CHA: 20, WIS: 10, LUK: 5, VIT: 3 }, fam: 1, fm: 180, notimer: 1 },
    { id: 'chores', cat: 'Family', n: 'Took a chore off your spouse’s plate', xp: { CHA: 4, WIS: 4 }, fam: 1, fm: 20, notimer: 1 },
    { id: 'milestone', cat: 'Family', n: 'Was there for your child’s milestone (first word, step, school event…)', xp: { CHA: 8, WIS: 10, LUK: 10 }, fam: 1, fm: 30, notimer: 1 },
    { id: 'praytogether', cat: 'Family', n: 'Prayed together with your spouse (morning devotion)', xp: { WIS: 4, CHA: 4 }, fam: 1, fm: 15, notimer: 1 },
    { id: 'kin', cat: 'Family', n: 'Called or visited parents or relatives', xp: { CHA: 5, WIS: 3 }, fam: 1, fm: 15, notimer: 1 },
    // VIT (manual — The 8 fills these automatically)
    { id: 'protein', cat: 'Vitality', n: 'Hit protein target', xp: { VIT: 6, STR: 2 } },
    { id: 'water', cat: 'Vitality', n: 'Hit water target', xp: { VIT: 4 } },
    // WIS
    { id: 'plan', tm: 5, cat: 'Wisdom', n: 'Planned tomorrow', xp: { WIS: 4 } },
    // Work → Gold
    { id: 'clinic', cat: 'Work', n: 'Clinic / OPD day', xp: { CHA: 3 }, g: 60 },
    { id: 'cs', cat: 'Work', n: 'Delivery or CS handled', xp: { DEX: 4 }, g: 15 },
  ];

  /* Built-in training-ground tests that set personal bests (PB). lower=true means smaller is better. */
  const TESTS = [
    { id: 'react', stat: 'AGI', n: 'Reaction time', unit: 'ms', lower: true, worst: 400, best: 180, max: 12, tool: 'react' },
    { id: 'ropePB', stat: 'AGI', n: 'Jump rope — most skips without a miss', unit: 'skips', worst: 0, best: 300, max: 8 },
    { id: 'ladderPB', stat: 'AGI', n: 'Ladder drill (in-in-out-out, 2 lengths)', unit: 's', lower: true, worst: 20, best: 8, max: 8, tool: 'timer' },
    { id: 'shuttle', stat: 'AGI', n: '5-10-5 shuttle run', unit: 's', lower: true, worst: 7, best: 4.6, max: 8, tool: 'timer' },
    { id: 'peg', stat: 'DEX', n: 'Lap box peg transfer (6 pegs there and back)', unit: 's', lower: true, worst: 180, best: 48, max: 12, tool: 'timer' },
    { id: 'ties', stat: 'DEX', n: 'One-hand ties in 1 minute', unit: 'ties', worst: 0, best: 30, max: 8, tool: 'counter' },
    { id: 'interrupt', stat: 'DEX', n: 'Simple interrupted sutures in 5 minutes', unit: 'sutures', worst: 0, best: 15, max: 10 },
    { id: 'icknot', stat: 'DEX', n: 'Intracorporeal knot (lap box)', unit: 's', lower: true, worst: 300, best: 60, max: 10, tool: 'timer' },
  ];

  /* Skill trees: titles unlock at stat values; each tier gives +5% XP to that stat. */
  const TREES = {
    STR: ['Iron Novice', 'Bar Warrior', 'Calisthenics Knight'],
    INT: ['Apprentice Scholar', 'Oncology Sage', 'Archmage of the Handbook'],
    DEX: ['Steady Hands', 'Knot Master', 'Laparoscopist'],
    AGI: ['Light Feet', 'Swift Hunter', 'Wind Walker'],
    CHA: ['Kind Healer', 'Silver Tongue', 'Beloved Mentor'],
    VIT: ['Rested', 'Iron Lungs', 'Unbreakable'],
    WIS: ['Reflective', 'Seer', 'Elder of the Ward'],
    LUK: ['Lucky Charm', 'Fortune’s Friend', 'Child of Destiny'],
  };
  const TIERS = [10, 25, 50];

  /* Books: chapter counts are editable in the app (Study tab). */
  const BOOKS = [
    { id: 'sgop', n: 'SGOP Treatment Handbook (2023)', ch: 20, line: 'onco' },
    { id: 'pbgo', n: 'PBGO / gyne-onco core references', ch: 10, line: 'onco' },
    { id: 'williams', n: 'Williams Obstetrics (MFM backup)', ch: 65, line: 'mfm' },
    { id: 'aieng', n: 'AI-engineer course', ch: 24, line: 'eng' },
  ];

  /* Quest lines. kind: main | side | backup | family. Steps: k = auto-check key, or manual. */
  const LINES = [
    { id: 'onco', n: 'Path of the Oncologist', kind: 'main', ic: '🎗', stat: 'INT', d: 'Get accepted into gynecologic oncology fellowship training — apply to UP-PGH and Jose R. Reyes Memorial Medical Center (JRRMMC) in October 2027. These are the only two SGOP-accredited programs; together they graduate about 5–6 gyne-oncologists a year, so seats are few.' },
    { id: 'mfm', n: 'The Second Road (MFM backup)', kind: 'backup', ic: '🤰', stat: 'INT', d: 'Maternal-fetal medicine fellowship — kept warm in case gyne-onco doesn’t work out. Hidden from Today until you activate it.' },
    { id: 'body', n: 'Iron Body (The 8)', kind: 'side', ic: '💪', stat: 'STR', d: 'Calisthenics milestones from The 8.' },
    { id: 'hands', n: 'Surgeon’s Hands', kind: 'side', ic: '🪡', stat: 'DEX', d: 'Suture pad, lap box and agility training that carries into the OR.' },
    { id: 'bard', n: 'The Bard', kind: 'side', ic: '🎹', stat: 'DEX', d: 'Piano, guitar, ukulele, drums, violin and voice with Music Studio. Music trains the hands and calms the mind: 15 minutes a day gives the 🎶 Serene buff.' },
    { id: 'coin', n: 'Merchant’s Road', kind: 'side', ic: '🪙', stat: 'CHA', d: 'Extra income: YouTube monetization plus other side income.' },
    { id: 'eng', n: 'The Artificer (AI engineer)', kind: 'side', ic: '🤖', stat: 'INT', d: 'Finish the AI-engineer course and its OB-GYN LLM capstone.' },
    { id: 'build', n: 'The Builder', kind: 'side', ic: '🏡', stat: 'WIS', d: 'Home projects: roof, backyard rig, A-frame house.' },
    { id: 'faith', n: 'The Morning Altar', kind: 'side', ic: '🕊', stat: 'WIS', d: 'A Bible verse with a reflection and a prayer, first thing in the morning (Worship tab).' },
    { id: 'family', n: 'Hearth & Home', kind: 'family', ic: '👨‍👩‍👧', stat: 'CHA', d: 'Party quests with your spouse and child.' },
  ];

  /* req: stat gates; boss: needs a score; pass: pass mark; due: YYYY-MM; auto: auto-complete check id */
  const Q = (line, id, t, o = {}) => Object.assign({ line, id, t, d: '', req: {}, reward: {}, steps: [] }, o);
  const QUESTS = [
    // ===== Main: gyne-onco =====
    Q('onco', 'o1', 'Scout the gates', { due: '2027-01', d: 'Contact the training offices of both programs. Ask: application window, documents, exam format (written / oral / interview), slots, fees. Write the answers into this quest’s notes — the dates below are estimates until you confirm them.', steps: ['UP-PGH Dept. of OB-GYN — Section of Gynecologic Oncology training office', 'JRRMMC Dept. of OB-GYN — Gynecologic Oncology training office', 'Ask a current fellow at each program what the exam really looks like'], reward: { WIS: 40, CHA: 20 } }),
    Q('onco', 'o2', 'Forge the document vault', { due: '2027-04', d: 'Get every document ready early so October is only about submitting.', steps: ['PRC ID / license', 'PBOG Diplomate certificate', 'POGS membership certificate', 'Certificate of residency completion (GCGMMC)', 'Medical diploma + TOR', 'Updated CV', '2×2 and passport photos', 'Recommendation letter 1', 'Recommendation letter 2', 'Recommendation letter 3 (ideally an SGOP fellow)', 'Letter of intent for UP-PGH', 'Letter of intent for JRRMMC'], reward: { CHA: 40, WIS: 20 }, g: 50 }),
    Q('onco', 'o3', 'Handbook — first pass', { due: '2027-06', d: 'Read or listen to every chapter of the SGOP Treatment Handbook once.', auto: 'book:sgop:1', reward: { INT: 150 } }),
    Q('onco', 'o4', 'Boss: Mock Written Exam I', { due: '2027-03', boss: true, pass: 70, d: 'A full-length timed mock exam. Deal damage with your score.', reward: { INT: 80, WIS: 10 } }),
    Q('onco', 'o5', 'Boss: Mock Written Exam II', { due: '2027-06', boss: true, pass: 75, req: { INT: 30 }, reward: { INT: 100, WIS: 10 } }),
    Q('onco', 'o6', 'Handbook — second pass', { due: '2027-09', d: 'Every chapter a second time (read or listened).', auto: 'book:sgop:2', reward: { INT: 200 } }),
    Q('onco', 'o7', 'Boss: Mock Written Exam III', { due: '2027-09', boss: true, pass: 80, req: { INT: 40 }, reward: { INT: 120, WIS: 15 } }),
    Q('onco', 'o8', 'Boss: Mock Oral Interview', { due: '2027-09', boss: true, pass: 75, req: { CHA: 25 }, d: 'Rehearse with Claude (PBOG-style oral cases + “why gyne-onco?”).', reward: { CHA: 60, INT: 40 } }),
    Q('onco', 'o9', 'Submit both applications', { due: '2027-10', gate: true, req: { INT: 45, CHA: 25 }, steps: ['Submitted to UP-PGH', 'Submitted to JRRMMC'], reward: { WIS: 50, LUK: 20 }, g: 100 }),
    Q('onco', 'o10', 'Gate Boss: Written Entrance Exam', { due: '2027-11', boss: true, gate: true, pass: 75, req: { INT: 50 }, d: 'Unlocks at INT 50 — the stat that says you’ve covered the Handbook.', reward: { INT: 250, LUK: 20 } }),
    Q('onco', 'o11', 'Gate Boss: Oral Interview', { due: '2027-12', boss: true, gate: true, pass: 75, req: { INT: 60, CHA: 40, WIS: 25 }, reward: { CHA: 200, WIS: 60 } }),
    Q('onco', 'o12', 'LEGENDARY: Accepted into gyne-onco fellowship', { due: '2028-01', gate: true, req: { INT: 60, CHA: 40 }, steps: ['Accepted — UP-PGH or JRRMMC'], reward: { INT: 500, CHA: 300, WIS: 200, LUK: 100 }, g: 1000, title: 'Oncologist-in-Training' }),
    // ===== Backup: MFM =====
    Q('mfm', 'm1', 'Map the MFM programs', { d: 'List accredited MFM (perinatology) fellowship programs, their windows and requirements.', steps: ['List programs', 'Requirements per program', 'Application windows'], reward: { WIS: 30, INT: 20 } }),
    Q('mfm', 'm2', 'Williams — high-yield chapters', { d: 'Cover the high-yield maternal-fetal chapters.', auto: 'book:williams:1', reward: { INT: 200 } }),
    Q('mfm', 'm3', 'Boss: MFM mock exam', { boss: true, pass: 75, req: { INT: 40 }, reward: { INT: 120 } }),
    // ===== Iron Body (auto from The 8) =====
    Q('body', 'b1', 'First workout logged in The 8', { auto: 'the8:sessions:1', reward: { STR: 30 } }),
    Q('body', 'b2', '12 workouts', { auto: 'the8:sessions:12', reward: { STR: 80, VIT: 20 } }),
    Q('body', 'b3', 'First full pull-up', { auto: 'the8:level:pullup:pullup', reward: { STR: 120 }, title: 'Bar Breaker' }),
    Q('body', 'b4', 'Full push-ups unlocked', { auto: 'the8:level:pushup:pushup', reward: { STR: 60 } }),
    Q('body', 'b5', 'Full dips unlocked', { auto: 'the8:level:dip:dip', reward: { STR: 80 } }),
    Q('body', 'b6', 'Bulgarian split squat unlocked', { auto: 'the8:level:split:bulgarian', reward: { STR: 80, AGI: 20 } }),
    Q('body', 'b7', '10 strict pull-ups in one set', { auto: 'the8:reps:pullup:10', reward: { STR: 250 }, title: 'Calisthenics Knight' }),
    Q('body', 'b8', '50 workouts', { auto: 'the8:sessions:50', reward: { STR: 200, VIT: 60 } }),
    Q('body', 'b10', 'L-sit Path — 12 sessions', { d: 'Run the L-sit Path routine in The 8 twelve times (8 drills + your L-sit hold).', auto: 'the8:routine:rlsit:12', reward: { STR: 80, AGI: 40 } }),
    Q('body', 'b11', 'Tuck L-sit — 15 seconds', { auto: 'the8:hold:lsit-tuck,lsit-one,lsit-full:15', reward: { STR: 60 } }),
    Q('body', 'b12', 'One-leg L-sit — 10 seconds', { auto: 'the8:hold:lsit-one,lsit-full:10', reward: { STR: 100 } }),
    Q('body', 'b13', 'DOING L-SIT — full L-sit for 10 seconds', { due: '2027-04', d: 'Both legs straight and level, on the parallettes, held 10 s — logged in The 8.', auto: 'the8:hold:lsit-full:10', reward: { STR: 250, AGI: 60, CHA: 40 }, title: 'L-Sit Master' }),
    Q('body', 'b14', 'Dumbbell complex — 8 sessions', { d: 'Run the 7-move dumbbell complex in The 8 eight times (10 reps each move, back to back).', auto: 'the8:routine:rcx:8', reward: { STR: 70, VIT: 40 } }),
    Q('body', 'b15', 'The full complex — 10 rounds in one session', { d: 'All 7 moves × 10 reps, 10 rounds, like the reel. Raise the routine to 10 rounds in The 8 when you are ready.', auto: 'the8:sets:cx-twist:10', reward: { STR: 160, VIT: 80, CHA: 30 }, title: 'Complex Crusher' }),
    Q('body', 'b16', 'Hemsworth vacation routine — 6 sessions', { d: 'Run the 17-move bands & kettlebell routine in The 8 six times, minimal rest between moves.', auto: 'the8:routine:rhv:6', reward: { STR: 60, AGI: 40, VIT: 30 } }),
    Q('body', 'b17', 'Thor’s full vacation — 3 rounds in one session', { d: 'All 17 moves, three rounds back to back. Raise the routine to 3 rounds in The 8 when you are ready.', auto: 'the8:sets:hv-deadbug:3', reward: { STR: 120, AGI: 60, VIT: 50 }, title: 'God of Thunder' }),
    Q('body', 'b9', 'Waist under half your height', { auto: 'body:wh:0.5', reward: { CHA: 120, VIT: 60 } }),
    // ===== Surgeon’s Hands =====
    Q('hands', 'h1', 'Set up the training ground', { steps: ['Suture pad + needle holders + forceps ready', 'Lap box set up with camera/phone', 'Pegs, rubber bands and a glove for cutting drills'], reward: { DEX: 30 } }),
    Q('hands', 'h2', 'Peg transfer under 90 s', { auto: 'pb:peg:90', reward: { DEX: 80 } }),
    Q('hands', 'h3', 'Peg transfer under 60 s', { auto: 'pb:peg:60', reward: { DEX: 150 }, title: 'Laparoscopist' }),
    Q('hands', 'h4', '20 one-hand ties in a minute', { auto: 'pb:ties:20', reward: { DEX: 100 } }),
    Q('hands', 'h5', '10 simple interrupted in 5 minutes', { auto: 'pb:interrupt:10', reward: { DEX: 120 } }),
    Q('hands', 'h6', 'Intracorporeal knot under 2 minutes', { auto: 'pb:icknot:120', reward: { DEX: 180 } }),
    Q('hands', 'h7', 'Reaction time under 250 ms', { auto: 'pb:react:250', reward: { AGI: 80 } }),
    Q('hands', 'h8', '200 skips without a miss', { auto: 'pb:ropePB:200', reward: { AGI: 120 } }),
    Q('hands', 'h9', '30 drill sessions', { auto: 'count:suture,knots,lapbox,nondom:30', reward: { DEX: 200 }, title: 'Knot Master' }),
    // ===== Bard =====
    ...['piano', 'guitar', 'uke', 'drums', 'violin', 'voice'].map((k, i) => {
      const nm = { piano: 'Piano', guitar: 'Guitar', uke: 'Ukulele', drums: 'Drums', violin: 'Violin', voice: 'Voice' }[k];
      return Q('bard', 'bd' + i, nm + ' — 10 hours of practice', { auto: `mins:${k}:600`, reward: k === 'voice' ? { CHA: 100 } : { DEX: 100 }, d: (k === 'violin' ? 'Needs a violin first (Music Studio Unit 1 only until then). ' : '') + 'Minutes Music Studio hears you play count automatically.' });
    }),
    Q('bard', 'bd6', 'Daily Serenade — 15 minutes of music on 7 days', { auto: 'mdays:15:7', reward: { DEX: 60, WIS: 40, VIT: 20 }, d: 'Music relaxes you. Any instrument or voice, as long as Music Studio hears it. Each such day also gives the 🎶 Serene buff.' }),
    Q('bard', 'bd7', 'Master 10 exercises (90+ in Music Studio)', { auto: 'count:mmaster:10', reward: { DEX: 120 }, title: 'Clean Hands' }),
    Q('bard', 'bd8', 'Five instruments in one week', { auto: 'mweek:5', reward: { DEX: 80, CHA: 30 }, d: 'Play five different instruments (voice counts) within any 7 days.' }),
    Q('bard', 'bd9', 'Clear Unit 5 “First songs” on any instrument in Music Studio', { auto: 'munit:4:1', reward: { DEX: 150, CHA: 50 } }),
    Q('bard', 'bd11', 'Unwind after duty — music after 5 duties', { auto: 'count:unwind:5', reward: { VIT: 60, WIS: 40 }, title: 'Bard of the Night Shift', d: 'Play 10+ minutes within a day after a 24-hour duty ends. Music after duty helps you come down from the shift.' }),
    Q('bard', 'bd12', 'Clear Unit 3 “Steady pulse” on four instruments', { auto: 'munit:2:4', reward: { DEX: 120, AGI: 20 } }),
    Q('bard', 'bd13', '100 hours of music', { auto: 'mtotal:6000', reward: { DEX: 400, CHA: 100, WIS: 100 }, title: 'Maestro' }),
    Q('bard', 'bd10', 'Play a full song for your family', { steps: ['Performed'], reward: { CHA: 80, DEX: 40 } }),
    // ===== Merchant’s Road (income) =====
    Q('coin', 'c1', 'YouTube: publish 10 videos', { auto: 'count:yt:10', reward: { CHA: 100 }, g: 100 }),
    Q('coin', 'c2', 'YouTube: 100 subscribers', { steps: ['100 subs reached'], reward: { CHA: 60 } }),
    Q('coin', 'c3', 'YouTube: 1,000 subscribers', { steps: ['1,000 subs reached'], reward: { CHA: 150 }, g: 200 }),
    Q('coin', 'c4', 'YouTube: monetized (YPP)', { d: 'YouTube Partner Program: 1,000 subscribers plus 4,000 public watch hours in 12 months, or 10 million Shorts views in 90 days.', steps: ['4,000 watch hours (or 10M Shorts views)', 'YPP application approved'], reward: { CHA: 300, LUK: 50 }, g: 500, title: 'Creator' }),
    Q('coin', 'c5', 'Side income: PBOG review tutoring', { d: 'You passed PBOG Part 1 (2025) and Part 2 (2026) — tutor next year’s examinees (oral case rehearsal, small group, online).', steps: ['Offer to 1 pilot student', 'Set a fee and schedule', 'First paid session'], reward: { CHA: 80, INT: 30 }, g: 200 }),
    Q('coin', 'c6', 'Side income: sell review notes', { d: 'Turn your PBOG oral-exam notes into a paid review packet.', steps: ['Outline the packet', 'Finish the first module', 'First sale'], reward: { INT: 50, CHA: 40 }, g: 150 }),
    Q('coin', 'c7', 'Side income: online OB-GYN consults', { d: 'Telemedicine slots on a consult platform or your own booking page.', steps: ['Choose a platform', 'Set hours that fit around duty', 'First paid consult'], reward: { CHA: 60 }, g: 150 }),
    Q('coin', 'c8', 'Emergency fund (6 months of expenses)', { steps: ['1 month saved', '3 months saved', '6 months saved'], reward: { WIS: 120, LUK: 40 } }),
    // ===== Artificer =====
    Q('eng', 'e1', 'Finish the AI-engineer course', { auto: 'book:aieng:1', reward: { INT: 250 } }),
    Q('eng', 'e2', 'Capstone: OB-GYN LLM assistant v1', { steps: ['Dataset / sources chosen', 'Working prototype', 'Tested on 20 real questions'], reward: { INT: 200, WIS: 50 }, title: 'Artificer' }),
    // ===== Builder =====
    Q('build', 'u1', 'Backyard calisthenics rig', { steps: ['SketchUp model done', 'Materials bought (stainless, 2×3 m)', 'Rig built', 'First session on the rig'], reward: { WIS: 60, STR: 40 } }),
    Q('build', 'u2', 'Roof renovation', { steps: ['Quotes from workers', 'Materials bought', 'Work done', 'Inspected after first heavy rain'], reward: { WIS: 80 }, g: 0 }),
    Q('build', 'u3', 'A-frame house plan (HOUSE 2) finalized', { steps: ['SketchUp design done', 'Cost estimate', 'Engineer/architect review'], reward: { WIS: 100, INT: 30 } }),
    // ===== Family =====
    Q('family', 'f1', 'Recruit your party', { d: 'Ask your spouse to make her own character (Party tab → Add a player on this phone, or on her phone). Let her pick her own goals.', steps: ['Spouse created a character', 'She picked at least 3 goals'], reward: { CHA: 50, LUK: 20 } }),
    Q('family', 'f2', '4 dates in a month', { auto: 'count30:date:4', reward: { CHA: 80, WIS: 30 } }),
    Q('family', 'f3', 'Family day (no phones)', { steps: ['Done'], reward: { WIS: 40, CHA: 40 } }),
    Q('faith', 'w1', 'First light — 7 morning devotions in a row', { auto: 'faithrun:7', reward: { WIS: 60, LUK: 10 }, title: 'Early Riser' }),
    Q('faith', 'w2', 'Before the day begins — devotion before 9 AM on 20 days', { auto: 'count:dvmorning:20', reward: { WIS: 80, VIT: 20 } }),
    Q('faith', 'w3', 'Thirty mornings at the altar', { auto: 'count:devotion:30', reward: { WIS: 120, CHA: 30, LUK: 20 }, title: 'Faithful' }),
    Q('faith', 'w4', 'Pray together 10 times', { auto: 'count:praytogether:10', reward: { WIS: 60, CHA: 60 }, title: 'Cord of Three' }),
    Q('faith', 'w5', 'All 64 devotions', { auto: 'count:devotion:64', reward: { WIS: 300, CHA: 80, LUK: 40 }, title: 'Keeper of the Word' }),
    Q('family', 'f4', 'Keep the hearth — reach your weekly family-time goal 4 weeks', { auto: 'hearth:4', reward: { CHA: 120, WIS: 60, LUK: 40 }, title: 'Hearthkeeper', d: 'Set the weekly goal in Train → Family (default 7 hours).' }),
    Q('family', 'f5', 'Bedtime stories — 30 nights', { auto: 'count:bedtime:30', reward: { CHA: 80, WIS: 60 }, title: 'Storyteller' }),
    Q('family', 'f6', 'Phone-free family meals on 7 days', { auto: 'count:meal:7', reward: { CHA: 30, WIS: 40, VIT: 30 } }),
    Q('family', 'f7', 'Homecoming — family time after 5 duties', { auto: 'count:homecoming:5', reward: { CHA: 60, VIT: 40, WIS: 30 }, d: 'The first family moment within a day after a duty ends gives a Homecoming bonus.' }),
    Q('family', 'f8', 'Four family outings or trips', { auto: 'count:outing:4', reward: { CHA: 150, WIS: 50, LUK: 30 }, g: 100, title: 'Wayfarer' }),
    Q('family', 'f9', '100 hours of play time with your child', { auto: 'mins:child:6000', reward: { CHA: 200, WIS: 150, VIT: 50 }, title: 'Hero Parent' }),
    Q('family', 'f10', '12 dates with your spouse', { auto: 'count:date:12', reward: { CHA: 150, WIS: 50, LUK: 30 }, title: 'Sweetheart' }),
  ];

  /* Goal templates for a new player (e.g. your spouse) to pick from. */
  const TEMPLATES = [
    { n: 'Get fit at home', line: 'body', steps: ['3 workouts a week for a month', 'First full push-up', 'Lose 3 cm off the waist'], stat: 'STR' },
    { n: 'Read 12 books this year', line: 'study', steps: ['3 books', '6 books', '12 books'], stat: 'INT' },
    { n: 'Learn an instrument', line: 'bard', steps: ['Practise 10 hours', 'Play one full song'], stat: 'DEX' },
    { n: 'Start a small business', line: 'coin', steps: ['Idea chosen', 'First product', 'First sale'], stat: 'CHA' },
    { n: 'Save an emergency fund', line: 'coin', steps: ['1 month', '3 months', '6 months'], stat: 'WIS' },
    { n: 'Sleep and eat better', line: 'vit', steps: ['7+ hours sleep for 2 weeks', 'Cook at home 5 days a week'], stat: 'VIT' },
    { n: 'Career milestone', line: 'career', steps: ['Define it', 'First step done', 'Achieved'], stat: 'INT' },
    { n: 'Learn a language', line: 'study', steps: ['30 days streak', 'First conversation'], stat: 'INT' },
    { n: 'Travel somewhere new', line: 'adv', steps: ['Destination picked', 'Booked', 'Went'], stat: 'LUK' },
    { n: 'Family time', line: 'family', steps: ['Weekly family day for a month'], stat: 'CHA' },
  ];

  /* Achievements (badge, check id) */
  const ACH = [
    ['first', 'First Steps', 'Log your first action', 'actions:1'],
    ['a100', 'Centurion', 'Log 100 actions', 'actions:100'],
    ['lv5', 'Adventurer', 'Reach level 5', 'level:5'],
    ['lv10', 'Veteran', 'Reach level 10', 'level:10'],
    ['lv25', 'Hero', 'Reach level 25', 'level:25'],
    ['streak7', 'One Week Strong', '7-day streak', 'streak:7'],
    ['streak30', 'Month of Iron Will', '30-day streak', 'streak:30'],
    ['streak100', 'Unstoppable', '100-day streak', 'streak:100'],
    ['boss1', 'Boss Slayer', 'Defeat your first boss', 'boss:1'],
    ['boss5', 'Raid Leader', 'Defeat 5 bosses', 'boss:5'],
    ['quest10', 'Quest Hunter', 'Complete 10 quests', 'quests:10'],
    ['quest30', 'Legend in the Making', 'Complete 30 quests', 'quests:30'],
    ['int25', 'Bookworm', 'INT 25', 'stat:INT:25'],
    ['int50', 'Handbook Master', 'INT 50', 'stat:INT:50'],
    ['dex25', 'Nimble Fingers', 'DEX 25', 'stat:DEX:25'],
    ['str25', 'Strongarm', 'STR 25', 'stat:STR:25'],
    ['cha25', 'Charmer', 'CHA 25', 'stat:CHA:25'],
    ['agi25', 'Quickstep', 'AGI 25', 'stat:AGI:25'],
    ['all10', 'Balanced Soul', 'Every stat at 10+', 'allstats:10'],
    ['gold1k', 'Treasure Hoard', 'Earn 1,000 Gold', 'gold:1000'],
    ['gold10k', 'Dragon’s Hoard', 'Earn 10,000 Gold', 'gold:10000'],
    ['raid4', 'Faithful Steward', '4 weekly raids', 'raids:4'],
    ['loot1', 'Treat Yourself', 'Claim your first loot', 'loot:1'],
    ['party', 'Party of Two', 'Have a party member', 'party:1'],
    ['chap10', 'Ten Chapters', 'Finish 10 chapters', 'chapters:10'],
    ['pb5', 'Record Breaker', 'Set 5 personal bests', 'pbs:5'],
    ['dv1', 'First Light', 'Your first morning devotion', 'count:devotion:1'],
    ['fam1', 'Family First', 'Your first proven family moment', 'count:famany:1'],
    ['hearth1', 'Warm Hearth', 'Reach your weekly family-time goal', 'hearthw:1'],
    ['music1', 'First Note', 'Music Studio heard you play', 'mtotal:1'],
    ['master1', 'In Tune', 'Master your first Music Studio exercise (90+)', 'count:mmaster:1'],
    ['serene7', 'Calm Waters', '7 Serene days', 'serene:7'],
    ['serene30', 'Zen Bard', '30 Serene days', 'serene:30'],
  ];

  const LOOT = [
    { n: 'Milk tea / favourite drink', p: 80 },
    { n: 'Movie night', p: 200 },
    { n: 'New book', p: 400 },
    { n: 'Nice dinner out with spouse', p: 800 },
    { n: 'Family staycation weekend', p: 3000 },
    { n: 'New gym gear', p: 1500 },
    { n: 'Instrument upgrade (violin?)', p: 5000 },
  ];

  const CLASSES = { // by top two stats
    'INT+DEX': 'Surgeon-Scholar', 'DEX+INT': 'Surgeon-Scholar', 'INT+CHA': 'Sage', 'CHA+INT': 'Sage', 'STR+AGI': 'Warrior', 'AGI+STR': 'Ranger',
    'STR+DEX': 'Blademaster', 'DEX+STR': 'Blademaster', 'DEX+AGI': 'Rogue', 'AGI+DEX': 'Rogue', 'CHA+DEX': 'Bard', 'DEX+CHA': 'Bard',
    'INT+WIS': 'Archmage', 'WIS+INT': 'Archmage', 'VIT+STR': 'Paladin', 'STR+VIT': 'Paladin', 'CHA+WIS': 'Priest', 'WIS+CHA': 'Priest',
  };

  return { STATS, ORDER, ACTIONS, TESTS, TREES, TIERS, BOOKS, LINES, QUESTS, TEMPLATES, ACH, LOOT, CLASSES };
})();
