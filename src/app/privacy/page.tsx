export default function Privacy() {
  return (
    <section className="page narrow">
      <p className="eyebrow">FAMILY RECORDINGS</p>
      <h1>Privacy in the kitchen.</h1>
      <article className="panel">
        <h3>Ask the cook first</h3>
        <p>
          Upload a recording only with permission from the people in it. A
          family share link lets anyone who receives it read the shared recipe.
          Publishing a sample requires separate permission.
        </p>
        <h3>Where the recording goes</h3>
        <p>
          Nuskha stores family media and recipe data in AWS in Northern
          Virginia. Amazon Transcribe processes speech and Amazon Bedrock
          processes video and frames. Global inference may process inputs in
          another supported AWS region.
        </p>
        <h3>Control your recipe</h3>
        <p>
          Revoke a family link from the recipe. Previously issued media URLs can
          work for a few more minutes. Recipients can retain copies they already
          downloaded. Delete a recipe to remove its stored video, frames,
          captions and recipe data. Raw transcript files expire after 30 days.
        </p>
      </article>
    </section>
  );
}
