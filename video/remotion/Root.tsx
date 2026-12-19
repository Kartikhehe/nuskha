import React from "react";
import { Composition, Still } from "remotion";
import { Film, Thumb } from "./Film";
import type { Plan } from "./plan";

const empty: Plan = {
  fps: 30,
  total: 30,
  fade: 9,
  scenes: [],
  site: "",
  repo: "",
  credit: "",
  thumb: { image: "", position: "center" },
};

export function Root() {
  return (
    <>
      <Composition
        id="Film"
        component={Film}
        width={1920}
        height={1080}
        fps={30}
        durationInFrames={30}
        defaultProps={{ plan: empty }}
        calculateMetadata={({ props }) => ({ durationInFrames: props.plan.total, fps: props.plan.fps })}
      />
      <Still id="Thumb" component={Thumb} width={1280} height={720} defaultProps={{ plan: empty }} />
    </>
  );
}
