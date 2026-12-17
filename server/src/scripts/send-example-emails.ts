// Sends 20 real-life example support emails to the local inbound email webhook, as an email service would,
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
  {
    from: { email: "maria.gonzalez@example.es", name: "María González" },
    subject: "Payment failed but my card works",
    text: `Hi,

My monthly renewal failed this morning and now I see a red banner saying "Payment failed - update your payment method". My card is fine, I used it for groceries an hour ago, and it doesn't expire until 2028.

Will I lose access to my courses? What should I do to fix the payment?

Thanks,
María`,
  },
  {
    from: { email: "accounts.payable@example-corp.com", name: "Priya Raman" },
    subject: "Invoice with company details needed",
    text: `Dear Learnwell team,

Our employee Daniel Fischer bought the "Cloud Fundamentals" course on 2 December with his own card, and we are reimbursing him. For our accounts we need an invoice showing:

Example Corp GmbH
Hauptstrasse 12, 10115 Berlin
VAT ID: DE123456789

The receipt he received only shows his name. Could you tell us how to get a proper invoice?

Best regards,
Priya Raman
Accounts Payable`,
  },
  {
    from: { email: "ollie.harris@example.co.uk", name: "Ollie Harris" },
    subject: "Can my brother use my account?",
    text: `Hi,

Quick question: my younger brother wants to do the Python course too. Is it OK if he logs in with my account on his laptop, or do we need two accounts? We'd be using it at different times.

Cheers,
Ollie`,
  },
  {
    from: { email: "fatou.diallo@example.sn", name: "Fatou Diallo" },
    subject: "How do I cancel my subscription?",
    text: `Hello,

I finished the course I needed and I'd like to stop my monthly subscription before it renews on the 28th. I looked in my profile but I can't find a cancel button anywhere.

Can you tell me where it is? I don't need a refund, I just don't want to be charged again.

Thank you,
Fatou`,
  },
  {
    from: { email: "wei.zhang@example.com", name: "Wei Zhang" },
    subject: "Can't watch lessons on the train",
    text: `Hi,

I commute 2 hours a day by train with almost no mobile signal. Is there any way to download lessons to my phone and watch them offline? I'm using the Android app.

Thanks!
Wei`,
  },
  {
    from: { email: "d.mueller.new@example.de", name: "David Müller" },
    subject: "Change email - old work address doesn't exist anymore",
    text: `Hello,

My Learnwell account is registered under my old work email (david.mueller@oldcompany.example). I left that company in September and the mailbox has been closed, so I can't receive the confirmation link to change it.

I'm writing from my new personal address. Can you move my account to this email? I can give you my order numbers or the last 4 digits of the card I paid with to prove it's me.

Thanks,
David Müller`,
  },
  {
    from: { email: "nkechi.eze@example.ng", name: "Nkechi Eze" },
    subject: "No sound in lesson videos",
    text: `Hi,

Since yesterday the lesson videos play but there's no sound at all. The volume in the player is up and not muted, and sound works on other websites. It happens in every course I tried, in both Chrome and Edge on Windows 11.

Did something change?

Nkechi`,
  },
  {
    from: { email: "samuel.cohen@example.com", name: "Samuel Cohen" },
    subject: "Progress reset to 0% - AGAIN",
    text: `Hi,

This is the third time I'm writing about this. My progress in "Intro to React" went back to 0% again overnight. Last week your colleague told me to clear my cache and log in again, which I did, and it worked for 3 days.

I've now lost track of which lessons I finished twice. Please can someone actually look at my account instead of sending the same steps?

Samuel`,
  },
  {
    from: { email: "ana.costa@example.pt", name: "Ana Costa" },
    subject: "Student discount?",
    text: `Hello,

I'm a full-time master's student at the University of Lisbon. Do you have a student discount for the annual plan? I can send my student card.

Thank you,
Ana Costa`,
  },
  {
    from: { email: "ryan.mitchell@example.com", name: "Ryan Mitchell" },
    subject: "Unauthorized charge on my card",
    text: `Hello,

I see a charge of $199 from Learnwell on my credit card dated 12 December that I did not make. I have never bought the annual plan; I only had a free trial in the summer and I never entered my card for anything else.

I'm contacting my bank about this as well. Please tell me what this charge is and refund it.

Ryan Mitchell`,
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
