// Onboarding flow, saved ("bookmarked") mentors and badges.
const router = require('express').Router();
const { one, all, run } = require('../db');
const { requireLogin, requireRole } = require('../lib/security');
const moments = require('../lib/moments');
const svc = require('../lib/services');
const ob = require('../lib/onboarding');

// "Thank you for signing up!" interstitial, then on to onboarding.
router.get('/welcome', requireLogin, (req, res) => {
  const next = req.user.role === 'mentee' ? '/onboarding' : '/profile/edit';
  res.render('welcome', { title: 'Welcome', next, bare: true });
});

// Step 1: the onboarding cutscene. Em asks a few questions, one at a time
// (grade already came from sign-up): fields, what they want to study or research, goals, how and when they
// like to meet, and a couple of extras. Without JavaScript it is one long form.
router.get('/onboarding', requireRole('mentee'), (req, res) => {
  const counts = Object.fromEntries(all(`SELECT p.industry, COUNT(*) n FROM users u JOIN profiles p ON p.user_id = u.id
    WHERE u.role = 'mentor' AND u.status = 'active' GROUP BY p.industry`).map(r => [r.industry, r.n]));
  const skills = [...new Set(all(`SELECT p.interests FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.role = 'mentor'`)
    .flatMap(r => svc.tags(r.interests)))].sort();
  const profile = one('SELECT * FROM profiles WHERE user_id = ?', req.user.id) || {};
  const user = one('SELECT email_notifications FROM users WHERE id = ?', req.user.id);
  res.render('onboarding/cutscene', { title: 'Set up your launch plan', INDUSTRIES: svc.INDUSTRIES, counts, skills, OB: ob,
    profile, emails: user.email_notifications, errors: [], bare: true });
});

router.post('/onboarding', requireRole('mentee'), (req, res) => {
  const { data: d, errors } = ob.parse(req.body);
  const flagged = svc.screenContent(`${d.major} ${d.goalText} ${d.school}`);
  if (flagged.length) errors.push('Please keep contact details and personal info off your profile.');
  if (errors.length) {
    req.session.flash = { type: 'error', text: errors.join(' ') };
    return res.redirect('/onboarding');
  }
  const profile = one('SELECT interests FROM profiles WHERE user_id = ?', req.user.id) || {};
  const majorTag = d.major && d.major.length <= 30 ? [d.major.toLowerCase()] : [];
  const merged = [...new Set([...svc.tags(profile.interests), ...d.fields.map(f => f.toLowerCase()), ...majorTag, ...d.skills])].slice(0, 12);
  run(`UPDATE profiles SET industry = ?, interests = ?, major = ?, goal_tags = ?, career_goals = ?,
         meet_pref = ?, free_times = ?, school = ?, visibility = ? WHERE user_id = ?`,
    d.fields[0], merged.join(', '), d.major, d.goals.join(','), d.goalText,
    d.meet, d.times.join(','), d.school, d.visibility, req.user.id);
  run('UPDATE users SET onboarded = 1, email_notifications = ? WHERE id = ?', d.emails, req.user.id);
  req.session.onboardFields = d.fields;
  // shown on the first full page after the match screen
  moments.set(req, { word: 'Ready!', say: "Let's go!", title: `You're all set, ${moments.first(req.user.name)}!`,
    body: 'Your matches are tuned to your answers. Send a request when someone feels right.', cta: 'Find mentors', href: '/mentors' });
  res.redirect('/onboarding/match');
});

// Step 2: "Making your mentor match…" then "Save a Mentor to Connect Later".
router.get('/onboarding/match', requireRole('mentee'), (req, res) => {
  const recommended = svc.recommendMentors(req.user.id, 8).map(m => m.id);
  const cards = recommended.length
    ? svc.mentorCards(req.user.id, `AND u.id IN (${recommended.map(() => '?').join(',')})`, recommended, '')
        .sort((a, b) => recommended.indexOf(a.id) - recommended.indexOf(b.id))
    : [];
  res.render('onboarding/match', { title: 'Save a Mentor to Connect Later', cards, bare: true });
});

// Bookmark toggle. Works as a normal form post or via fetch (returns JSON).
router.post('/mentors/:id/save', requireRole('mentee'), (req, res) => {
  const mentor = one(`SELECT id, name FROM users WHERE id = ? AND role = 'mentor' AND status = 'active'`, req.params.id);
  const wantsJson = (req.get('accept') || '').includes('application/json');
  if (!mentor) return wantsJson ? res.status(404).json({ error: 'Not found' }) : res.redirect('/mentors');
  const exists = one('SELECT 1 FROM saved_mentors WHERE mentee_id = ? AND mentor_id = ?', req.user.id, mentor.id);
  if (exists) run('DELETE FROM saved_mentors WHERE mentee_id = ? AND mentor_id = ?', req.user.id, mentor.id);
  else run('INSERT INTO saved_mentors (mentee_id, mentor_id) VALUES (?, ?)', req.user.id, mentor.id);
  if (wantsJson) return res.json({ saved: !exists });
  req.session.flash = { type: 'success', text: exists ? `Removed ${mentor.name} from saved mentors.` : `Saved ${mentor.name}.` };
  res.redirect(req.get('referer') && req.get('referer').startsWith(`${req.protocol}://${req.get('host')}`) ? req.get('referer') : '/saved');
});

router.get('/saved', requireRole('mentee'), (req, res) => {
  const cards = svc.mentorCards(req.user.id, 'AND EXISTS (SELECT 1 FROM saved_mentors sm WHERE sm.mentee_id = ? AND sm.mentor_id = u.id)', [req.user.id], 'ORDER BY u.name');
  res.render('saved', { title: 'Saved mentors', cards });
});

router.get('/badges', requireLogin, (req, res) => {
  if (req.user.role === 'admin') return res.redirect('/admin');
  res.render('badges', { title: 'Your badges', list: svc.badges(req.user) });
});

module.exports = router;
