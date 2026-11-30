"use strict";

const bcrypt = require("bcryptjs");

/* Demo content seeded into an empty database so Inkwell looks alive
 * on first run. All demo accounts use the password "demo1234". */

const DAY = 24 * 60 * 60 * 1000;

function isoDaysAgo(days) {
  return new Date(Date.now() - days * DAY).toISOString();
}

const users = [
  {
    id: "u_maya",
    name: "Maya Chen",
    username: "maya",
    email: "maya@inkwell.dev",
    bio: "Product designer. I write about interfaces, attention, and the things worth leaving out.",
    createdAt: isoDaysAgo(240)
  },
  {
    id: "u_daniel",
    name: "Daniel Okafor",
    username: "daniel",
    email: "daniel@inkwell.dev",
    bio: "Engineer working on unglamorous infrastructure. Occasional essays on craft and patience.",
    createdAt: isoDaysAgo(320)
  },
  {
    id: "u_lena",
    name: "Lena Berg",
    username: "lena",
    email: "lena@inkwell.dev",
    bio: "Essayist and writing teacher. Collector of small true sentences.",
    createdAt: isoDaysAgo(180)
  }
];

const articles = [
  {
    id: "a_quiet_page",
    authorId: "u_lena",
    title: "The Quiet Power of a Blank Page",
    subtitle: "Why the first ten minutes of writing should feel like nothing at all.",
    tags: ["writing", "craft"],
    daysAgo: 2,
    likes: ["u_maya", "u_daniel"],
    body: [
      "There is a particular silence that arrives when you sit down to write. Not the silence of an empty room, but the silence of a page that has not decided what it wants to be yet. Most people treat that silence as an emergency. They fill it with anything — a headline, a list, a confession — just to make the cursor move.",
      "",
      "I have come to think the silence is the work.",
      "",
      "## The myth of the running start",
      "",
      "We are taught that good writing begins with momentum. Outline first. Freewrite. Do not stop until you hit a thousand words. All of that advice is useful, and all of it assumes the same thing: that the page is a container waiting to be filled.",
      "",
      "But a page is not a container. It is a conversation, and conversations require listening before they require speaking.",
      "",
      "> The blank page is not a test. It is a room you have not walked into yet.",
      "",
      "When I teach workshops, I ask people to sit with the page for five minutes before writing anything. No phone, no outline, no music with lyrics. The first two minutes are uncomfortable. The next three are where the interesting sentences come from.",
      "",
      "## Start with the smallest true sentence",
      "",
      "You do not need to begin with your thesis. You need to begin with something you actually believe. A small, unglamorous sentence will do:",
      "",
      "- The light in this kitchen is wrong.",
      "- I have been wrong about this for years.",
      "- My father never explained the rules, only the consequences.",
      "",
      "Each of these is a door. You cannot know where it leads until you put your hand on it.",
      "",
      "## Permission to write badly",
      "",
      "The first draft is not a draft of the piece you will publish. It is a draft of the questions you need to answer. Treat it as a private document. Nothing you write in the first twenty minutes is binding.",
      "",
      "The writers I admire most are not the ones with the best first sentences. They are the ones who are willing to be bored, to be uncertain, to sit in the quiet long enough for a real thought to arrive.",
      "",
      "So tomorrow morning, before the news and the messages and the small emergencies of the day, try this: open a page, and leave it blank for a little longer than feels comfortable.",
      "",
      "Something will show up. It usually does."
    ].join("\n")
  },
  {
    id: "a_fewer_features",
    authorId: "u_maya",
    title: "Why Your Interface Needs Fewer Features",
    subtitle: "Restraint is a feature. Here is how to practice it.",
    tags: ["design", "product"],
    daysAgo: 6,
    likes: ["u_daniel", "u_lena"],
    body: [
      "Every product meeting starts the same way: someone describes a problem, and within ten minutes the room has agreed on a new button. The button is not the problem. The reflex is.",
      "",
      "## Addition is the default",
      "",
      "Adding is legible. You can point at a new control and say, \"There it is. We shipped.\" Removing is invisible. Nobody demos the screen that stayed simple. This asymmetry means that products accumulate features the way houses accumulate boxes in the garage — gradually, reasonably, and then all at once.",
      "",
      "The cost is rarely visible in a single feature. It shows up in the aggregate:",
      "",
      "- A settings page with forty toggles and no story about which ones matter.",
      "- A toolbar where every icon is someone's roadmap item.",
      "- A first-run experience that explains nine things before it lets you do one.",
      "",
      "## Count the cost, not the capability",
      "",
      "Before adding anything, I ask three questions.",
      "",
      "**What does this replace?** A feature that replaces nothing is usually a feature that competes with something. Not always bad — but now the user has to choose.",
      "",
      "**What will this make harder to find?** Attention is a fixed budget. Every new element spends some of it.",
      "",
      "**What would we remove if this works?** If the answer is nothing, the feature probably is not a simplification. It is an addition.",
      "",
      "> Good interfaces are not the ones with the most capabilities. They are the ones where the next step is obvious.",
      "",
      "## Practice subtraction on purpose",
      "",
      "Once a quarter, open your product and try to complete the three most common tasks with half the visible controls. You will not ship that version. You will learn which controls you actually miss, and which ones you only defended because you built them.",
      "",
      "The best feature might be the one you decide not to build, and the best design decision might be the one nobody notices.",
      "",
      "Restraint is not the absence of ambition. It is ambition with a budget."
    ].join("\n")
  },
  {
    id: "a_slow_software",
    authorId: "u_daniel",
    title: "Notes on Building Slow Software",
    subtitle: "Three years to ship a feature sounds like failure. Sometimes it is the whole point.",
    tags: ["engineering", "craft"],
    daysAgo: 11,
    likes: ["u_maya"],
    body: [
      "Last month we shipped a feature that took three years to design. It has one screen, two buttons, and no settings. By the standards of modern roadmaps it is a scandal. By the standards of the people who use it, it is the first time the product has felt calm.",
      "",
      "## Speed is a local optimization",
      "",
      "Fast teams are good at answering questions. Slow teams are good at deciding which questions matter. Most organizations optimize the first and quietly starve the second.",
      "",
      "The result is motion without direction: a changelog that grows faster than the product improves.",
      "",
      "## What slow actually means",
      "",
      "Slow does not mean idle. It means the work spends more time in the parts of the process that do not produce screenshots:",
      "",
      "- Talking to people who stopped using the product, and asking why without defending anything.",
      "- Writing down the decision, including the options we rejected and what would change our mind.",
      "- Building the smallest version that can be wrong, and then letting it be wrong for a while.",
      "",
      "None of this looks like progress in a weekly demo. All of it shows up two years later as a product that does not need to be explained.",
      "",
      "> The best software feels inevitable. Inevitability is expensive to manufacture and impossible to rush.",
      "",
      "## The discipline of waiting",
      "",
      "Waiting is only useful if it is active. A team that waits without a hypothesis is just late. The difference is whether you can answer, at any moment, \"What are we learning this week that we could not have learned last week?\"",
      "",
      "If the answer is nothing, you are not being slow. You are being stuck.",
      "",
      "Slow software is not a lifestyle. It is a bet that the problems worth solving are the ones that do not fit in a sprint.",
      "",
      "Some bets take a while to pay off. That is what makes them bets."
    ].join("\n")
  },
  {
    id: "a_editing_guide",
    authorId: "u_lena",
    title: "A Field Guide to Editing Your Own Work",
    subtitle: "You cannot edit what you have not written. Here is what to do after.",
    tags: ["writing", "editing"],
    daysAgo: 18,
    likes: ["u_maya", "u_daniel"],
    body: [
      "Editing is the part of writing that feels most like work and least like art. That is exactly why it works. The draft is where you discover what you meant; the edit is where you decide whether it is worth saying.",
      "",
      "## Read it out loud",
      "",
      "This is the oldest advice in the book, and the only technique that has never failed me. Your eye will forgive a clumsy sentence. Your mouth will not.",
      "",
      "Read standing up if you can. Read to a closed door. Read the paragraph you are proudest of and listen for the place where you speed up — that is usually where you are hiding something.",
      "",
      "## Cut the throat-clearing",
      "",
      "Almost every first draft begins with a warm-up: two sentences of context, one apology, a definition nobody asked for. Find the first sentence that could only belong to this piece, and consider starting there.",
      "",
      "> The first paragraph is often a runway. You do not have to show the runway to the passengers.",
      "",
      "Common warm-ups:",
      "",
      "- \"In today's world...\"",
      "- \"It is important to note that...\"",
      "- \"I have been thinking a lot about...\"",
      "",
      "Each one is a polite way of postponing the point.",
      "",
      "## Make one argument",
      "",
      "A piece with three arguments is three pieces wearing a trench coat. Choose the claim you can defend in a single sentence, then let every paragraph either support it, complicate it, or get out of the way.",
      "",
      "## Stop while it is still a little alive",
      "",
      "The temptation at the end of an edit is to sand everything smooth. Resist it. Leave one sentence that surprises you. Leave the small odd detail that does not quite fit the thesis but is true.",
      "",
      "Polish is not the goal. Resonance is.",
      "",
      "Put the piece down for a day. Come back with a stranger's eyes. Cut ten percent. Publish before you are ready, but after you are honest."
    ].join("\n")
  },
  {
    id: "a_boring_tech",
    authorId: "u_daniel",
    title: "The Case for Boring Technology",
    subtitle: "The most interesting products are often built on the least interesting stack.",
    tags: ["engineering", "career"],
    daysAgo: 25,
    likes: ["u_lena"],
    body: [
      "The most reliable system I have ever worked on was built with a framework everyone had stopped arguing about. It had a boring database, boring deployment, and a boring on-call rotation. It also had the lowest incident rate of anything I have touched.",
      "",
      "## Novelty has a carrying cost",
      "",
      "Every new tool you adopt is a decision you will have to revisit: upgrades, security patches, the person who understood it leaving. Novelty is not free. It is a loan against future attention.",
      "",
      "That does not mean never adopt anything. It means paying the interest on purpose.",
      "",
      "## Boring is a relative term",
      "",
      "\"Boring\" is not a property of a technology. It is a property of your team's relationship to it. Postgres is boring to one team and exotic to another. The question is not \"Is this cool?\" but \"How many people here can debug it at 3 a.m.?\"",
      "",
      "> Choose technology that makes the interesting parts of your product possible, then spend your novelty budget there.",
      "",
      "## Where to spend your weirdness",
      "",
      "You get a small budget of novelty per product. Spend it on the thing users will notice. Spend it on the interaction that has never existed before. Spend it on the problem that made you start the company.",
      "",
      "Do not spend it on your message queue.",
      "",
      "## A practical test",
      "",
      "Before adopting a tool, ask:",
      "",
      "1. Who will own this in two years?",
      "2. What is the migration path out?",
      "3. What breaks on a quiet Tuesday?",
      "",
      "If nobody can answer the second question, the first one is already a problem.",
      "",
      "Boring technology is not a lack of imagination. It is imagination pointed at the part that matters."
    ].join("\n")
  }
];

async function seedDatabase(pool) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    /* Guards against two instances starting at the same time. */
    await client.query("SELECT pg_advisory_xact_lock(482731)");

    const existing = await client.query("SELECT COUNT(*)::int AS count FROM users");
    if (existing.rows[0].count > 0) {
      await client.query("ROLLBACK");
      return false;
    }

    const passwordHash = bcrypt.hashSync("demo1234", 10);

    for (const u of users) {
      await client.query(
        `INSERT INTO users (id, name, username, email, password_hash, bio, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [u.id, u.name, u.username, u.email, passwordHash, u.bio, u.createdAt]
      );
    }

    for (const a of articles) {
      const createdAt = isoDaysAgo(a.daysAgo);
      await client.query(
        `INSERT INTO articles (id, author_id, title, subtitle, body, tags, published, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9)`,
        [
          a.id,
          a.authorId,
          a.title,
          a.subtitle,
          a.body,
          JSON.stringify(a.tags),
          true,
          createdAt,
          createdAt
        ]
      );

      for (const userId of a.likes) {
        await client.query(
          "INSERT INTO likes (article_id, user_id, created_at) VALUES ($1, $2, $3)",
          [a.id, userId, createdAt]
        );
      }
    }

    await client.query("COMMIT");
    return true;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch (e) {
      /* the connection may already be broken */
    }
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { seedDatabase };
