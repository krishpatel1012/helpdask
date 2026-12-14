// Adds 100 realistic sample support tickets to the dev database, to try out sorting
// (and later filtering) on the Tickets page. The data is the same on every run.
// Safe to re-run: does nothing if the sample tickets are already there.
// Run: bun run --filter server db:seed:tickets          (add -- --reset to recreate them)
import { TicketStatus } from "./generated/prisma/enums";
import { prisma } from "./lib/db";

const COUNT = 100;

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to add sample tickets with NODE_ENV=production.");
  process.exit(1);
}

// Students who write in. About one in five has no display name, like real email clients.
const STUDENTS: { name: string | null; email: string }[] = [
  { name: "Riya Shah", email: "riya.shah@example.com" },
  { name: "Arjun Mehta", email: "arjun.mehta92@example.com" },
  { name: "Priya Nair", email: "priya.nair@example.org" },
  { name: "Liam O'Connor", email: "liam.oconnor@example.net" },
  { name: "Sofia Rossi", email: "sofia.rossi@example.com" },
  { name: "Mohammed Al-Farsi", email: "m.alfarsi@example.org" },
  { name: null, email: "kevin.tran88@example.com" },
  { name: "Emma Johansson", email: "emma.johansson@example.net" },
  { name: "Daniel Kim", email: "daniel.kim@example.com" },
  { name: "Aisha Bello", email: "aisha.bello@example.org" },
  { name: null, email: "studyhard2025@example.com" },
  { name: "Lucas Moreau", email: "lucas.moreau@example.net" },
  { name: "Hannah Weber", email: "hannah.weber@example.com" },
  { name: "Rahul Verma", email: "rahul.verma@example.org" },
  { name: "Chloe Martin", email: "chloe.martin@example.com" },
  { name: null, email: "j.peterson@example.net" },
  { name: "Mei Lin", email: "mei.lin@example.com" },
  { name: "Carlos Mendoza", email: "carlos.mendoza@example.org" },
  { name: "Fatima Zahra", email: "fatima.zahra@example.net" },
  { name: "Noah Williams", email: "noah.williams@example.com" },
  { name: null, email: "codinglearner@example.org" },
  { name: "Ananya Iyer", email: "ananya.iyer@example.com" },
  { name: "Tom Becker", email: "tom.becker@example.net" },
  { name: "Grace Okafor", email: "grace.okafor@example.com" },
  { name: "Yuki Tanaka", email: "yuki.tanaka@example.org" },
  { name: null, email: "mark.d@example.com" },
  { name: "Isabella Garcia", email: "isabella.garcia@example.net" },
  { name: "Vikram Singh", email: "vikram.singh@example.com" },
  { name: "Olivia Brown", email: "olivia.brown@example.org" },
  { name: "Ethan Clarke", email: "ethan.clarke@example.com" },
  { name: null, email: "nina.p@example.net" },
  { name: "Zara Ahmed", email: "zara.ahmed@example.com" },
  { name: "Mateo Silva", email: "mateo.silva@example.org" },
  { name: "Sneha Kulkarni", email: "sneha.kulkarni@example.com" },
  { name: "Jack Thompson", email: "jack.thompson@example.net" },
  { name: "Leila Haddad", email: "leila.haddad@example.com" },
  { name: null, email: "pythonfan@example.org" },
  { name: "Ben Carter", email: "ben.carter@example.com" },
  { name: "Ama Mensah", email: "ama.mensah@example.net" },
  { name: "Kabir Joshi", email: "kabir.joshi@example.com" },
];

// Real-life support emails: general questions, technical problems and refund requests.
const EMAILS: { subject: string; body: string }[] = [
  // General questions
  { subject: "When does the next cohort start?", body: "Hi, I'd like to join the Full-Stack Web Development course. When does the next cohort start, and is there a deadline to sign up?" },
  { subject: "Do I get a certificate after finishing?", body: "Hello, will I receive a certificate when I complete the Data Science course? Can I add it to LinkedIn?" },
  { subject: "Can I change my enrolled course?", body: "I enrolled in UI/UX Design but I think the Frontend course fits me better. Can I switch without paying again?" },
  { subject: "Is there a student discount?", body: "I'm a university student. Do you offer any student discount or payment plan for the bootcamp?" },
  { subject: "How long do I have access to the course?", body: "If I buy the course today, how long will I have access to the videos and exercises?" },
  { subject: "Where is my certificate?", body: "I finished all modules of the Python Basics course last week, but I can't find my certificate anywhere on my dashboard." },
  { subject: "Name on certificate is wrong", body: "My certificate says 'Prya Nair' instead of 'Priya Nair'. Could you please correct it and send a new one?" },
  { subject: "Can I pause my subscription?", body: "I'm travelling for a month. Is it possible to pause my monthly subscription instead of cancelling?" },
  { subject: "Do you offer invoices for my employer?", body: "My company will reimburse the course. Can you send an invoice with our company name and VAT number?" },
  { subject: "Are the live sessions recorded?", body: "I'm in a different time zone and can't attend the live Q&A. Are the sessions recorded so I can watch later?" },
  { subject: "Question about prerequisites", body: "Do I need to know JavaScript before starting the React course, or does it cover the basics?" },
  { subject: "How do I contact my mentor?", body: "The course page says I have a mentor, but I don't see how to message them. Where can I find that?" },
  { subject: "Can I download the videos?", body: "I have a slow internet connection at home. Is there a way to download lessons to watch offline?" },
  { subject: "Group enrolment for my team", body: "We're a team of 8 developers and would like to enrol together. Do you have team pricing?" },
  // Technical questions
  { subject: "I can't log in to my account", body: "Since yesterday I get 'Invalid credentials' when I log in, even though I'm sure my password is right. I already tried resetting it." },
  { subject: "Password reset email never arrives", body: "I've requested a password reset three times but no email arrives. I checked my spam folder too." },
  { subject: "Video does not play", body: "The lesson videos in Module 3 show a black screen with a spinning wheel. Other modules work fine. I'm using Chrome on Windows." },
  { subject: "Quiz submit button not working", body: "When I click 'Submit' on the Module 5 quiz nothing happens. I've tried twice and lost my answers both times." },
  { subject: "Progress not saved", body: "I completed lessons 1 to 6 but my progress bar still shows 0%. I logged out and in again, no change." },
  { subject: "Code editor keeps freezing", body: "The in-browser code editor freezes after a few minutes, and I have to reload the page. Is this a known issue?" },
  { subject: "Error 500 when uploading my assignment", body: "I get 'Something went wrong (500)' when I upload my project zip (about 12 MB). Is there a size limit?" },
  { subject: "Subtitles out of sync", body: "In the 'Intro to SQL' lesson the subtitles are about 5 seconds behind the audio. Makes it hard to follow." },
  { subject: "App crashes on my iPhone", body: "The mobile app closes as soon as I open a lesson. iPhone 13, iOS 18. I reinstalled it but it still crashes." },
  { subject: "Can't access course after payment", body: "I paid for the Data Analytics course an hour ago (I have the receipt) but it still says 'Buy now' on the course page." },
  { subject: "Two-factor code not accepted", body: "My authenticator app codes are always rejected. I think my phone's time is correct. Now I'm locked out." },
  { subject: "Exercise tests fail but my output is correct", body: "In exercise 4.2 my function returns exactly the expected output but the tests still fail. Could the checker be wrong?" },
  { subject: "Dark mode text unreadable", body: "In dark mode, the code samples in the lessons are dark grey on black and almost impossible to read." },
  { subject: "Can't change my email address", body: "I want to update my email from my old university address, but the settings page gives an error when I save." },
  { subject: "Download link for resources is broken", body: "The 'Download starter files' link in the React project lesson leads to a 404 page." },
  { subject: "Login loop with Google account", body: "When I sign in with Google it sends me back to the login page again and again." },
  { subject: "Notifications not turning off", body: "I disabled email notifications in my settings but I still get a reminder email every day." },
  // Refund requests
  { subject: "Refund for my course", body: "I bought the Machine Learning course by mistake, I meant to buy the beginner one. I haven't started it. Can I get a refund?" },
  { subject: "Charged twice for the same course", body: "My bank statement shows two charges of $49 for the Python course on the same day. Please refund the duplicate." },
  { subject: "Request refund - course not as described", body: "The course description said it covers Docker and Kubernetes, but there's only one short video about Docker. I'd like a refund." },
  { subject: "Cancel subscription and refund last month", body: "I forgot to cancel before the renewal date. I haven't used the platform this month. Could you refund the last payment?" },
  { subject: "Refund request: technical issues", body: "I couldn't watch most of the videos due to the playback problem I reported two weeks ago. I'd like a refund." },
  { subject: "Refund for unused bootcamp seat", body: "Due to a family emergency I can't attend the bootcamp starting next week. What are my refund options?" },
  { subject: "Wrong currency charged", body: "I was charged in USD instead of EUR and my bank added a conversion fee. Can you refund the difference?" },
  { subject: "Refund still not received", body: "You approved my refund 10 days ago but the money hasn't arrived on my card yet. Can you check the status?" },
  { subject: "Accidental annual plan purchase", body: "I wanted the monthly plan but clicked annual. Can you refund it and switch me to monthly?" },
];

// Small deterministic random generator (mulberry32), so every run creates the same data.
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(next: () => number, items: T[]): T {
  return items[Math.floor(next() * items.length)] as T;
}

const HOUR = 60 * 60 * 1000;
const next = random(2026);
const now = Date.now();

const tickets = Array.from({ length: COUNT }, (_, i) => {
  const student = pick(next, STUDENTS);
  const email = pick(next, EMAILS);
  // Spread over the last 60 days; ticket 0 is the oldest.
  const createdAt = new Date(now - (COUNT - i) * 14 * HOUR - Math.floor(next() * 10 * HOUR));
  const ageDays = (now - createdAt.getTime()) / (24 * HOUR);
  // Older tickets are more likely to be dealt with; recent ones are mostly still open.
  const roll = next();
  const status =
    ageDays < 5
      ? roll < 0.85 ? TicketStatus.Open : TicketStatus.Resolved
      : roll < 0.25 ? TicketStatus.Open : roll < 0.75 ? TicketStatus.Resolved : TicketStatus.Closed;
  const updatedAt =
    status === TicketStatus.Open
      ? createdAt
      : new Date(createdAt.getTime() + (1 + Math.floor(next() * 72)) * HOUR);
  return {
    subject: email.subject,
    body: `${email.body}\n\nThanks,\n${student.name ?? student.email.split("@")[0]}`,
    studentEmail: student.email,
    studentName: student.name,
    status,
    createdAt,
    updatedAt: updatedAt.getTime() > now ? new Date(now) : updatedAt,
  };
});

// Sample tickets are recognised by their students' emails, which only this script uses.
const sampleWhere = { studentEmail: { in: STUDENTS.map((s) => s.email) } };

try {
  if (process.argv.includes("--reset")) {
    const { count } = await prisma.ticket.deleteMany({ where: sampleWhere });
    console.log(`Deleted ${count} sample tickets.`);
  }
  const existing = await prisma.ticket.count({ where: sampleWhere });
  if (existing > 0) {
    console.log(`${existing} sample tickets already exist. Use -- --reset to recreate them.`);
  } else {
    const { count } = await prisma.ticket.createMany({ data: tickets });
    console.log(`Created ${count} sample tickets.`);
  }
} finally {
  await prisma.$disconnect();
}
