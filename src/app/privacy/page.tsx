import type { Metadata } from "next";
import Link from "next/link";
export const metadata: Metadata = {
  title: "Privacy",
  description:
    "How Nuskha handles family cooking videos, voice answers and recipes.",
};
export default function Privacy() {
  return (
    <section className="page narrow privacy">
      <p className="eyebrow">FAMILY RECORDINGS</p>
      <h1>Privacy in the kitchen.</h1>
      <article className="panel">
        <h3>Ask the cook first</h3>
        <p>
          Upload a recording only with permission from the people in it. Before
          every upload Nuskha shows a short notice in English and Hindi and asks
          for three separate choices: turning the video into a recipe (needed),
          sharing it with your family space, and keeping the original video
          after the recipe is made. Your choices, the notice version and the
          time are kept with the recipe as its consent record.
        </p>
        <h3>Where the recording goes</h3>
        <p>
          Nuskha stores family media and recipe data in AWS in Northern Virginia
          (us-east-1). Amazon Transcribe processes speech, Amazon Bedrock reads
          video and frames, and Amazon Polly reads questions and steps aloud.
          Global inference may process inputs in another supported AWS region.
          No recording or voice note is used to train a model.
        </p>
        <h3>Voice answers from the cook</h3>
        <p>
          A Pucho link lets the cook answer open questions by voice without an
          account. Each link works for 7 days and 10 answers, and the recipe
          owner can revoke it at any time. Voice notes are stored with the
          recipe and removed when the recipe is deleted. Spoken answers are
          screened before they change the recipe, and every change is marked as
          coming from her voice in the recipe history.
        </p>
        <h3>Family links</h3>
        <p>
          A family link lets someone read one recipe without an account. Before
          a link works, Amazon Rekognition looks for faces in each shared photo
          and Nuskha pixelates every face it finds; the link serves only those
          blurred copies. The original recording goes with a link only if you
          tick that choice, and faces in video are not blurred. A link lasts 7
          days, 30 days or until you revoke it, and replacing or revoking it
          deletes its copies. Face detection can miss a face that is turned away
          or partly hidden, so look at the shared page before you send it.
        </p>
        <h3>Report a page</h3>
        <p>
          Every public recipe page has “Report this page”. Reports do not ask
          who you are. A Nuskha reviewer reads each report and can revoke the
          link straight away.
        </p>
        <h3>Recipes saved on your phone</h3>
        <p>
          “Save for the kitchen” keeps a copy of a recipe and its photos in this
          browser so it opens with no signal. The video is not saved. Signing
          out, or deleting your account from this device, removes the saved
          copies.
        </p>
        <h3>Questions about a recipe</h3>
        <p>
          When you ask a question about a recipe, Nuskha answers from that
          recording and says so. Answers from general cooking knowledge are
          labelled as general. Questions are screened for safety and are not
          kept after the answer is shown.
        </p>
        <h3>Withdraw or delete</h3>
        <p>
          From the recipe you can revoke a family link, delete only the original
          video while keeping the recipe, or withdraw consent and delete the
          recipe with its video, frames, captions, voice notes and recipe data.
          From your <Link href="/app/account">account</Link> you can download
          everything or erase your account. Previously issued media URLs can
          work for a few more minutes, and recipients can retain copies they
          already downloaded. Raw transcript files expire after 30 days.
        </p>
        <h3>India’s data protection rules</h3>
        <p>
          The Digital Personal Data Protection Rules, 2025 were notified on 14
          November 2025, with most duties coming into force in phases over the
          following 18 months. Nuskha is built toward them: notice in plain
          language before collection, consent for each purpose, withdrawal as
          easy as giving consent, deletion on request and a record of what was
          agreed. This page describes how the product works, not legal advice.
        </p>
      </article>
    </section>
  );
}
