import type { Metadata } from "next";
import Image from "next/image";
import { CircleMark } from "@/components/CircleMark";
import { SITE_URL } from "@/lib/email.server";
import portrait from "@/public/events/betina-bethlem-wide.webp";
import { ApplyForSeat } from "../perfect/ApplyForSeat";
import "../perfect/perfect.css";
import "../first-moon/first-moon.css";

const title = "Wild Card, a Circle with Betina Bethlem";
const description = "Tarot began as a game. A live group reading with Betina Bethlem on the first new moon of the year. Thursday 7 January, 6pm UK, online.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title,
  description,
  openGraph: { title, description, url: "/wild-card", siteName: "Circle", type: "website" },
  twitter: { card: "summary_large_image", title, description },
};

/** The public page for Wild Card (first called First Moon; its seat requests keep the event key "first-moon"): what people land on from a shared link, and where they apply for a seat. */
export default function WildCardPage() {
  return (
    <main className="event first-moon">
      <div className="first-moon-moon" aria-hidden="true" />
      <div className="event-portrait">
        <Image src={portrait} alt="Betina Bethlem" fill priority sizes="(min-width: 900px) 50vw, 100vw" />
        <CircleMark className="event-mark" />
      </div>
      <article className="event-body">
        <h1 className="event-title">Wild Card</h1>
        <p className="event-with">A Circle with Betina Bethlem</p>

        <div className="event-copy">
          <p>2027 is dealing you in. Come and play.</p>
          <p>Tarot began as a card game. It was invented in 1430s Italy for wealthy nobles, who played it like a Renaissance version of bridge. Only 350 years later, in 18th-century France, did anyone think to use the cards for divination.</p>
          <p>Tarot was never meant to be mysterious. It was playful and social, a way of reading the room.</p>
          <p>Betina Bethlem brings that spirit back. She carries Brazilian, Scottish and Romanian heritage, and a lineage of mysticism that runs through her family. She is a modern mystic, yogi and artist, the founder of Born Witchy, and the creator of Cosmic Codes, a tarot deck that blends traditional symbolism with art history, fashion and contemporary culture.</p>
          <p>On the first new moon of the year, a time to set intentions for the year ahead, she gives a live group reading: playful, intimate, and more revealing than you might expect. Open to the tarot-curious and to seasoned readers alike.</p>
        </div>

        <p className="event-when event-when-end">Thursday 7 January · 6pm UK</p>
        <p className="event-opens">Betina reads for the room, then everyone joins in. You’re welcome to ask, or simply listen.</p>
        <p className="event-facts">45 minutes. Small group. Invite only. Online. Not recorded.</p>
        <ApplyForSeat event="first-moon" className="first-moon-apply" />
      </article>
    </main>
  );
}
