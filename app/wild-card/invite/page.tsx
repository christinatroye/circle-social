import { inviteMetadata } from "@/lib/invite-page";
import WildCardPage, { metadata as publicPage } from "../page";

/** The invite version of Wild Card, for people Christina invites personally: the same page with Accept invitation, kept out of search. */
export const metadata = inviteMetadata(publicPage, "wild-card");
export default WildCardPage;
