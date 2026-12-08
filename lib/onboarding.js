// What the onboarding cutscene asks students, in one place: the choices it
// offers (views/onboarding/cutscene.ejs), how answers are checked and saved
// (routes/discover.js), how they read on a profile, and the words matching uses.
const { INDUSTRIES } = require('./services');

const GRADES = ['9th grade', '10th grade', '11th grade', '12th grade', 'College', 'Gap year or other'];

// key -> label shown on chips and the profile; words help matching (lib/services.js).
// Matching checks whether a mentor's bio contains the word, so keep them 5+ letters.
const GOALS = {
  careers:    { label: 'Explore careers',       words: ['career'] },
  major:      { label: 'Choose a major',        words: ['college', 'major'] },
  college:    { label: 'College applications',  words: ['college', 'application', 'essay'] },
  internship: { label: 'Land an internship',    words: ['internship'] },
  research:   { label: 'Join a research lab',   words: ['research'] },
  portfolio:  { label: 'Build a portfolio',     words: ['portfolio', 'design'] },
  interviews: { label: 'Practice interviews',   words: ['interview'] },
  resume:     { label: 'Resume feedback',       words: ['resume'] },
};

const MEET = { video: 'Video calls', chat: 'Text chat', either: 'Either works' };
const TIMES = { afternoons: 'Weekday afternoons', evenings: 'Weekday evenings', weekends: 'Weekends' };

// a few ideas per field for "what do you want to study or research?"
const MAJORS = {
  'Technology': ['Computer science', 'Data science', 'Cybersecurity'],
  'Healthcare': ['Pre-med', 'Nursing', 'Public health'],
  'Business & Finance': ['Business', 'Economics', 'Accounting'],
  'Engineering': ['Mechanical engineering', 'Electrical engineering', 'Civil engineering'],
  'Law & Government': ['Political science', 'Pre-law', 'Public policy'],
  'Education': ['Education', 'Psychology', 'Child development'],
  'Arts & Design': ['Graphic design', 'Film', 'Architecture'],
  'Science & Research': ['Biology research', 'Chemistry', 'Environmental science'],
  'Media & Communications': ['Journalism', 'Communications', 'Marketing'],
  'Trades & Manufacturing': ['Electrician apprenticeship', 'Welding', 'Construction management'],
};

const clip = (s, n) => String(s || '').trim().replace(/\s+/g, ' ').slice(0, n);
const list = (v) => [].concat(v || []).map(String);

// Checks one submission. Returns { data, errors }; unknown choices are dropped.
function parse(body) {
  const errors = [];
  const fields = list(body.fields).filter((f) => INDUSTRIES.includes(f));
  if (fields.length < 3) errors.push('Pick at least 3 fields.');
  const grade = GRADES.includes(body.grade) ? body.grade : '';
  if (!grade) errors.push('Choose your grade.');
  const data = {
    grade,
    fields,
    skills: list(body.skills).map((s) => clip(s, 30).toLowerCase()).filter(Boolean).slice(0, 8),
    major: clip(body.major, 80),
    goals: [...new Set(list(body.goals).filter((g) => GOALS[g]))],
    goalText: clip(body.career_goals, 800),
    meet: MEET[body.meet] ? body.meet : 'either',
    times: [...new Set(list(body.times).filter((t) => TIMES[t]))],
    school: clip(body.school, 100),
    visibility: body.visibility === 'connections' ? 'connections' : 'public',
    emails: body.email_notifications ? 1 : 0,
  };
  return { data, errors };
}

// "Join a research lab · Resume feedback" etc. for the profile page
const goalLabels = (csv) => String(csv || '').split(',').map((k) => GOALS[k.trim()] && GOALS[k.trim()].label).filter(Boolean);
const timeLabels = (csv) => String(csv || '').split(',').map((k) => TIMES[k.trim()]).filter(Boolean);
// extra words a mentor's bio can match against
const goalWords = (csv) => String(csv || '').split(',').flatMap((k) => (GOALS[k.trim()] ? GOALS[k.trim()].words : []));

module.exports = { GRADES, GOALS, MEET, TIMES, MAJORS, parse, goalLabels, timeLabels, goalWords };
