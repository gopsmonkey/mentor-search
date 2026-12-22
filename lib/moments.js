// "Moments": the short, loud celebrations (views/partials/moment.ejs).
//
// Two ways one gets shown:
//  - Something you just did (sent a request, booked a session...): the route calls
//    set(req, {...}) before redirecting, and the next full page shows it once.
//  - Something that happened to you (a mentee booked you, your resume review is
//    in...): lib/services.js celebrate() stores a row in the celebrations table,
//    shown on your next full page and marked seen as it's shown.
//
// The two biggest steps (a mentor said yes, a first session done) are "big":
// they last longer, with a bigger jingle and the other person flying in for a high five.
const BIG = new Set(['accepted', 'first-session']);

// word: the big chunky word; say: Em's speech bubble
const KIND = {
  accepted: { word: 'Matched!', say: 'High five!' },
  'first-session': { word: 'Milestone!', say: 'First one done!' },
  'new-request': { word: 'Requested!', say: 'Someone picked you!' },
  booked: { word: 'Booked!', say: 'Mark your calendar!' },
  'resume-ready': { word: 'Ready!', say: 'Fresh feedback!' },
  review: { word: 'Stars!', say: 'Look at that!' },
  endorsed: { word: 'Endorsed!', say: 'Skills noticed!' },
};

function forCelebration(c) {
  return {
    ...(KIND[c.kind] || { word: 'Yay!', say: 'Woohoo!' }),
    title: c.title, body: c.body || '', big: BIG.has(c.kind),
    other: c.other_name ? { name: c.other_name, color: c.other_color } : null,
  };
}

function set(req, m) {
  if (req.session) req.session.moment = { word: m.word, say: m.say, title: m.title, body: m.body || '' };
}

const first = (name) => String(name || '').split(' ')[0];

module.exports = { BIG, KIND, forCelebration, set, first };
