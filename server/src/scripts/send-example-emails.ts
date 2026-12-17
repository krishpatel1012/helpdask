// Sends 10 real-life example support emails to the local inbound email webhook, as an email service would,
// so each becomes a ticket. They have no category, so the AI classifies them (and, with AUTO_RESOLVE=on,
// answers the ones the knowledge base covers and escalates the rest). Running it again adds them again.
// Needs the server running (bun run dev). Uses PORT and INBOUND_EMAIL_SECRET from .env.
// Run: bun run --filter server email:examples
type ExampleEmail = { from: { email: string; name?: string }; subject: string; text: string };

const EXAMPLES: ExampleEmail[] = [
  {
    from: { email: "meera.patel@example.com", name: "Meera Patel" },
    subject: "Locked out after changing phones",
    text: `Hi,

I got a new phone last weekend and since then I can't get into my Learnwell account. I type my email and password, and the page just says "Invalid email or password". I'm 100% sure the password is right because it's saved in my password manager.

I clicked "Forgot password" twice yesterday but nothing has shown up in my inbox. I have an assignment due on Friday for the Web Development course, so I'm getting a bit worried.

Can you help me get back in?

Thanks,
Meera`,
  },
  {
    from: { email: "j.okonkwo@example.org", name: "James Okonkwo" },
    subject: "Charged twice this month",
    text: `Hello,

I just checked my bank app and I was charged $29.00 twice on 14 December for my monthly subscription. Both payments say "LEARNWELL* SUBSCRIPTION". I only have one account, and I only got one receipt email.

Could you please refund the second charge? I can send a screenshot of the statement if that helps (with the card number hidden).

Regards,
James Okonkwo`,
  },
  {
    from: { email: "sara.lindqvist@example.net", name: "Sara Lindqvist" },
    subject: "Videos in Module 4 keep buffering",
    text: `Hi support team,

Every video in Module 4 of "Data Analysis with Python" stops after 10-20 seconds and buffers forever. Modules 1 to 3 play fine, and YouTube and Netflix work normally on the same Wi-Fi, so I don't think it's my internet.

I'm on a MacBook Air with Safari 18. I tried clearing the cache and it didn't change anything.

Is there something wrong with these videos, or should I try something else?

Best,
Sara`,
  },
  {
    from: { email: "anna.nowak@example.com", name: "Anna Nowak" },
    subject: "My certificate has my old surname",
    text: `Good afternoon,

I finished the UX Design Foundations course last week (very good course, thank you!). The certificate shows my maiden name "Anna Kowalska", but I got married in October and my name is now Anna Nowak. I already changed it in my profile.

Could you tell me how to get a certificate issued with the name Anna Nowak? I want to add it to my LinkedIn and send it to my employer.

Kind regards,
Anna`,
  },
  {
    from: { email: "dev.team.lead@example.io", name: "Rachel Green" },
    subject: "Pricing for 15 developers",
    text: `Hi there,

I lead an engineering team of 15 at a mid-size logistics company. We're interested in the "Modern JavaScript" and "Testing in Practice" courses for the whole team, starting in February.

A few questions:
1. Do you have team or volume pricing?
2. Can I see each person's progress as a manager?
3. Can we pay by bank transfer against an invoice instead of a card?

If it's easier to talk on a call, I'm free most afternoons (CET).

Thanks,
Rachel Green
Engineering Manager`,
  },
  {
    from: { email: "kofi.asante@example.com" },
    subject: "Course I paid for isn't showing",
    text: `hey

paid for the SQL for Beginners course about 2 hours ago, got the receipt email (order LW-58213) but when I log in the course is not in My Courses and the course page still says Buy now. didn't get charged twice or anything just can't see it

kofi`,
  },
  {
    from: { email: "lena.fischer@example.de", name: "Lena Fischer" },
    subject: "Mistake in lesson 3.2 solution?",
    text: `Hello,

In "Algorithms 101", lesson 3.2 (Binary search), the solution video says the loop should be "while low < high", but with the example array [1, 3, 5, 7] and target 7 that version never checks the last element and returns -1. I think it should be "while low <= high", or high should start at the array length.

The automatic tests for exercise 3.2 also accept the wrong version, which confused me for an hour.

Not a big deal, but I thought you'd want to know.

Lena`,
  },
  {
    from: { email: "pedro.alves@example.com.br", name: "Pedro Alves" },
    subject: "Refund please, I can't follow the course",
    text: `Hi,

I bought the Machine Learning Bootcamp 5 days ago. I'm sorry but it's much more advanced than I expected. The first module already uses linear algebra I don't know, and the description said "no prior experience needed".

I have only watched about 3 videos. I would like a refund, or if that's not possible, to switch to a beginner course.

Thank you,
Pedro`,
  },
  {
    from: { email: "hiroshi.sato@example.jp", name: "Hiroshi Sato" },
    subject: "How long will I keep access?",
    text: `Hello,

I'm thinking about buying the Full-Stack Web Development course, but I work full time and might need a year or more to finish it.

If I buy it now, how long can I access the videos and the exercises? And will I still get updates if you add new lessons later?

Thank you in advance,
Hiroshi`,
  },
  {
    from: { email: "chloe.dubois@example.fr", name: "Chloé Dubois" },
    subject: "Please delete my account and my data",
    text: `Hello,

I'd like to close my Learnwell account and have all my personal data deleted, as I won't be using the platform anymore. My account is under this email address.

I have an active annual subscription until March. Will deleting the account cancel it? And is any of the remaining time refunded?

Please confirm once it's done.

Chloé Dubois`,
  },
];

const url = `http://localhost:${process.env.PORT ?? 3000}/api/webhooks/inbound-email`;
let failed = 0;

for (const email of EXAMPLES) {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-webhook-secret": process.env.INBOUND_EMAIL_SECRET ?? "",
    },
    body: JSON.stringify(email),
  });
  if (response.ok) {
    console.log(`${response.status}  ${email.subject}`);
  } else {
    failed++;
    console.error(`${response.status}  ${email.subject}: ${JSON.stringify(await response.json())}`);
  }
}

console.log(`Sent ${EXAMPLES.length - failed} of ${EXAMPLES.length} example emails to ${url}.`);
if (failed > 0) process.exit(1);
