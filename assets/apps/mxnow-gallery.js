// MXNOW page: the tour video's play button and the arrows of the row of screens.
(() => {
  const strip = document.getElementById("mx-strip");
  if (!strip) return;
  const video = document.getElementById("mx-tour");
  const play = strip.querySelector(".mx-play");
  if (video && play) {
    // With this script, a big play button over the first frame; without it, the video's own controls.
    video.controls = false;
    play.hidden = false;
    play.addEventListener("click", () => {
      play.hidden = true;
      video.controls = true;
      video.play();
    });
  }
  const [back, more] = document.querySelectorAll(".mx-nav button");
  if (!back || !more) return;
  const step = () => {
    const f = strip.querySelectorAll("figure");
    return f.length > 1 ? f[1].offsetLeft - f[0].offsetLeft : strip.clientWidth;
  };
  const update = () => {
    back.disabled = strip.scrollLeft < 4;
    more.disabled = strip.scrollLeft + strip.clientWidth > strip.scrollWidth - 4;
  };
  back.addEventListener("click", () => strip.scrollBy({ left: -step(), behavior: "smooth" }));
  more.addEventListener("click", () => strip.scrollBy({ left: step(), behavior: "smooth" }));
  strip.addEventListener("scroll", update, { passive: true });
  addEventListener("resize", update);
  update();
})();
