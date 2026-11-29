import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { phaseFor, type ArrivalData, type Phase } from "@/lib/arrival";
import { isHostAuthenticated } from "@/lib/host-auth.server";
import { deviceKey, deviceState, guestForToken, othersInCircle, seatCount, takeWaitlistSeat, touch, wallFor, warmthFor, CIRCLE_CAPACITY } from "@/lib/guests.server";
import Arrival from "./Arrival";
import "./arrival.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Circle", robots: { index: false, follow: false } };

/** The public invitation for each Circle, shown to the speaker. */
const INVITATIONS: Record<string, string> = { alien: "https://luma.com/d1bodo24", perfect: "https://in.entercircle.co/perfect/invite", trust: "https://in.entercircle.co/trust/invite" };
// What guests said, hand-picked by Christina, shown only to the speaker on their after page.
const PRAISE: Record<string, string[]> = {
  perfect: [
    "Heather was incredibly inspiring and insightful.",
    "Heather was great and the format is super cool. It was very interesting and totally outside of my usual bubble.",
    "Thank you Heather for an incredible hour. So many thoughtful questions from the Circle as well. I wonder what comes next: how will the Sephora Kids of today\u2019s own children rebel against them?",
    "Great session, thank you Heather and everyone that contributed with their reflections.",
    "What an important conversation amongst women. We need more of those!",
    "I enjoyed exploring the different nuances of the topic and the food for thought.",
    "All the smart women who opened up and asked wise questions.",
    "Loved the content.",
    "Gratitude for this conversation.",
    "Change the culture & systems, not the individual\u2019s behaviour.",
    "I feel so soft in my body now.",
  ],
};

// Why guests asked for a seat, hand-picked by Christina from their requests, shown only to the speaker before the Circle.
const REASONS: Record<string, string[]> = {
  trust: [
    "I\u2019ve heard Jimmy speak and he is a marvel!",
    "Wikipedia is everything good about the Internet.",
    "Trust is more important than ever, and hearing from Jimmy on this would be a privilege.",
    "Jimmy is a legend. And his perspective will be important.",
    "Learning about how Wikipedia is handling trust in the AI age.",
    "I\u2019m interested in trust since reading Niklas Luhmann.",
    "In my lifetime we\u2019ve seen major shifts that have required us to redefine the ways we assess trustworthiness, namely the shift online and the global pandemic; I believe we will navigate the AI transition, but is there a cost every time we redefine trust?",
  ],
};

const PHASES: Phase[] = ["before", "reveal", "day", "after"];
/** Circles where guests can send warmth to the circle after the reveal. */
const WARMTH = new Set(["trust"]);

export default async function GuestPage({ params, searchParams }: PageProps<"/[token]">) {
  const { token } = await params;
  // Only for Christina signed in to /host (or on a preview deployment), ?phase=reveal (or before, day, after) shows that moment early.
  // Guests always see the moment the clock gives them.
  const asked = process.env.VERCEL_ENV === "preview" || await isHostAuthenticated() ? (await searchParams).phase : undefined;
  const found = await guestForToken(token);
  if (!found) notFound();
  const { guest, circle } = found;
  const device = deviceState(guest, await deviceKey());
  // A guest on the waitlist keeps a working link while the Circle has room. Someone who already holds the link takes the
  // place as soon as they open it; a first visit takes it when they hold the circle to enter (claimLink). Once the Circle
  // is full, the link shows as closed, like a removed guest's.
  if (guest.waitlisted_at) {
    const room = device === "mine" ? await takeWaitlistSeat(guest.id, circle.id) : await seatCount(circle.id) < CIRCLE_CAPACITY;
    if (!room) notFound();
  }
  // When this guest was last here, before this visit counts, so warmth sent since then can greet them.
  const seenBefore = guest.last_seen_at;
  if (device === "mine") await touch(guest.id);

  const phase = PHASES.find(p => p === asked) ?? phaseFor(circle.starts_at, circle.reveal_at);
  const trusted = device !== "elsewhere";

  const data: ArrivalData = {
    token,
    device,
    phase,
    firstVisit: !guest.first_opened_at || device === "open",
    me: {
      first: guest.first_name,
      name: trusted ? guest.name : guest.first_name,
      speaker: guest.role === "speaker",
      introduction: trusted ? guest.introduction : "",
      shared: guest.shared,
      beenBefore: guest.been_before,
      confirmed: Boolean(guest.introduction_confirmed_at),
      cancelled: Boolean(guest.cancelled_at),
    },
    circle: {
      slug: circle.slug, title: circle.title, speaker: circle.speaker, speakerLine: circle.speaker_line, question: circle.question,
      startsAt: circle.starts_at, revealAt: circle.reveal_at, roomUrl: trusted && (phase === "day" || phase === "reveal") ? circle.room_url : null,
      inviteUrl: INVITATIONS[circle.slug] ?? null,
      seats: trusted ? await seatCount(circle.id) : 0,
    },
    // Before the reveal, only the speaker and the host (Christina) show.
    others: !trusted ? [] : (await othersInCircle(circle.id, guest.id)).filter(person => phase !== "before" || person.speaker || person.host),
    wall: trusted && (phase === "reveal" || phase === "day") ? await wallFor(circle.id, guest.id) : [],
    praise: trusted && phase === "after" && guest.role === "speaker" ? PRAISE[circle.slug] ?? [] : [],
    reasons: trusted && phase !== "after" && guest.role === "speaker" ? REASONS[circle.slug] ?? [] : [],
    // Trust only, from the reveal: whether this guest sent warmth, and who sent it since their last visit.
    warmth: trusted && phase === "reveal" && WARMTH.has(circle.slug) ? await warmthFor(circle.id, guest.id, seenBefore) : undefined,
  };
  return <Arrival data={data} />;
}
