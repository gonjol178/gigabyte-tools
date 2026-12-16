"use strict";
/* Gigabyte tools — all math runs locally in the browser. No data leaves the page. */

var UNITS = {
  B:   { label: "bytes (B)",        bytes: 1 },
  KB:  { label: "kilobytes (KB)",   bytes: 1e3 },
  MB:  { label: "megabytes (MB)",   bytes: 1e6 },
  GB:  { label: "gigabytes (GB)",   bytes: 1e9 },
  TB:  { label: "terabytes (TB)",   bytes: 1e12 },
  KiB: { label: "kibibytes (KiB)",  bytes: 1024 },
  MiB: { label: "mebibytes (MiB)",  bytes: 1024 ** 2 },
  GiB: { label: "gibibytes (GiB)",  bytes: 1024 ** 3 },
  TiB: { label: "tebibytes (TiB)",  bytes: 1024 ** 4 },
  Mb:  { label: "megabits (Mb)",    bytes: 1e6 / 8 },
  Gb:  { label: "gigabits (Gb)",    bytes: 1e9 / 8 }
};

function toBytes(value, unit) { return value * UNITS[unit].bytes; }
function fromBytes(bytes, unit) { return bytes / UNITS[unit].bytes; }

/* Seconds to move `bytes` at `mbps` megabits/sec with `overheadPct` protocol loss. */
function transferSeconds(bytes, mbps, overheadPct) {
  var effective = mbps * 1e6 * (1 - (overheadPct || 0) / 100);
  if (!(effective > 0)) return Infinity;
  return (bytes * 8) / effective;
}

/* File size in bytes for a stream of `mbps` video + `audioKbps` audio over `seconds`. */
function streamBytes(mbps, audioKbps, seconds) {
  return ((mbps * 1e6) + (audioKbps * 1e3)) * seconds / 8;
}

/* Hours of streaming at `mbps` that fit in `bytes` of data. */
function quotaHours(bytes, mbps) {
  if (!(mbps > 0)) return Infinity;
  return (bytes * 8) / (mbps * 1e6) / 3600;
}

function fmt(n) {
  if (!isFinite(n)) return "—";
  if (n === 0) return "0";
  var abs = Math.abs(n);
  var opts;
  if (abs >= 1000) opts = { maximumFractionDigits: 0 };
  else if (abs >= 100) opts = { maximumFractionDigits: 1 };
  else if (abs >= 1) opts = { maximumFractionDigits: 2 };
  else opts = { maximumSignificantDigits: 3 };
  return n.toLocaleString("en-US", opts);
}

function fmtDuration(totalSeconds) {
  if (!isFinite(totalSeconds)) return "—";
  var s = Math.round(totalSeconds);
  if (s < 60) return s + (s === 1 ? " second" : " seconds");
  var d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600),
      m = Math.floor((s % 3600) / 60), sec = s % 60;
  var parts = [];
  if (d) parts.push(d + (d === 1 ? " day" : " days"));
  if (h) parts.push(h + (h === 1 ? " hour" : " hours"));
  if (m) parts.push(m + (m === 1 ? " minute" : " minutes"));
  if (sec && !d && !h) parts.push(sec + (sec === 1 ? " second" : " seconds"));
  return parts.join(", ");
}

function num(el, fallback) {
  var v = parseFloat(el && el.value);
  return isFinite(v) && v >= 0 ? v : (fallback || 0);
}
function $(id) { return document.getElementById(id); }
function onInput(ids, fn) {
  ids.forEach(function (id) {
    var el = $(id);
    if (el) { el.addEventListener("input", fn); el.addEventListener("change", fn); }
  });
  fn();
}

/* ---------- Home quick converter ---------- */
function initQuick() {
  if (!$("q-value")) return;
  onInput(["q-value", "q-from", "q-to"], function () {
    var bytes = toBytes(num($("q-value")), $("q-from").value);
    $("q-result").innerHTML =
      fmt(num($("q-value"))) + " " + $("q-from").value + " = <span>" +
      fmt(fromBytes(bytes, $("q-to").value)) + " " + $("q-to").value + "</span>";
  });
}

/* ---------- Full converter ---------- */
function initConverter() {
  if (!$("c-value")) return;
  onInput(["c-value", "c-from"], function () {
    var value = num($("c-value")), from = $("c-from").value;
    var bytes = toBytes(value, from);
    $("c-big").innerHTML = fmt(value) + " " + from + " = <span>" +
      fmt(fromBytes(bytes, from === "GB" ? "MB" : "GB")) + " " +
      (from === "GB" ? "MB" : "GB") + "</span>";
    var rows = Object.keys(UNITS).map(function (u) {
      var hl = u === from ? ' class="hl"' : "";
      return "<tr" + hl + "><td>" + UNITS[u].label + '</td><td class="num">' +
        fmt(fromBytes(bytes, u)) + " " + u + "</td></tr>";
    }).join("");
    $("c-table").innerHTML = rows;
  });
}

/* ---------- Transfer time ---------- */
function initTransfer() {
  if (!$("t-size")) return;
  var speeds = [10, 25, 50, 100, 300, 1000];
  onInput(["t-size", "t-unit", "t-speed", "t-overhead"], function () {
    var bytes = toBytes(num($("t-size")), $("t-unit").value);
    var speed = num($("t-speed")), overhead = Math.min(90, num($("t-overhead")));
    var secs = transferSeconds(bytes, speed, overhead);
    $("t-big").innerHTML = "<span>" + fmtDuration(secs) + "</span>";
    if (isFinite(secs) && secs > 0) {
      var done = new Date(Date.now() + secs * 1000);
      $("t-sub").textContent = "Starting now, it finishes around " +
        done.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) +
        " on " + done.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }) + ".";
    } else {
      $("t-sub").textContent = "Enter a file size and a connection speed.";
    }
    $("t-table").innerHTML = speeds.map(function (sp) {
      var hl = sp === speed ? ' class="hl"' : "";
      return "<tr" + hl + "><td>" + sp + ' Mbps</td><td class="num">' +
        fmtDuration(transferSeconds(bytes, sp, overhead)) + "</td></tr>";
    }).join("");
  });
}

/* ---------- Video storage ---------- */
function initVideo() {
  if (!$("v-preset")) return;
  $("v-preset").addEventListener("change", function () {
    if (this.value !== "custom") $("v-bitrate").value = this.value;
    update();
  });
  function update() {
    var bitrate = num($("v-bitrate")), audio = num($("v-audio"));
    var seconds = num($("v-minutes")) * 60 + num($("v-seconds"));
    var bytes = streamBytes(bitrate, audio, seconds);
    var perHour = streamBytes(bitrate, audio, 3600);
    $("v-big").innerHTML = "<span>" + fmt(fromBytes(bytes, "GB")) + " GB</span> " +
      "(" + fmt(fromBytes(bytes, "MB")) + " MB)";
    $("v-perhour").textContent = fmt(fromBytes(perHour, "GB")) + " GB";
    $("v-gib").textContent = fmt(fromBytes(bytes, "GiB")) + " GiB";
    [64, 128, 256, 512].forEach(function (card) {
      var el = $("v-card-" + card);
      if (el) el.textContent = bytes > 0 ? fmt(Math.floor(card * 1e9 / bytes)) : "—";
    });
  }
  onInput(["v-bitrate", "v-audio", "v-minutes", "v-seconds"], update);
}

/* ---------- Data quota ---------- */
var ACTIVITIES = [
  { name: "Music streaming (128 kbps)", mbps: 0.128 },
  { name: "Video calls (HD)", mbps: 1.5 },
  { name: "SD video (480p)", mbps: 1.5 },
  { name: "HD video (720p)", mbps: 3 },
  { name: "Full HD video (1080p)", mbps: 5 },
  { name: "4K video", mbps: 15 }
];
function initQuota() {
  if (!$("d-data")) return;
  onInput(["d-data", "d-unit", "d-activity"], function () {
    var bytes = toBytes(num($("d-data")), $("d-unit").value);
    var act = ACTIVITIES[parseInt($("d-activity").value, 10)] || ACTIVITIES[0];
    var hours = quotaHours(bytes, act.mbps);
    $("d-big").innerHTML = "<span>" + fmt(hours) + " hours</span> of " +
      act.name.toLowerCase();
    $("d-perhour").textContent = fmt(fromBytes(streamBytes(act.mbps, 0, 3600), "GB")) + " GB";
    $("d-table").innerHTML = ACTIVITIES.map(function (a, i) {
      var hl = a === act ? ' class="hl"' : "";
      return "<tr" + hl + "><td>" + a.name + '</td><td class="num">' +
        fmt(fromBytes(streamBytes(a.mbps, 0, 3600), "GB")) + ' GB</td><td class="num">' +
        fmt(quotaHours(bytes, a.mbps)) + " hours</td></tr>";
    }).join("");
  });
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", function () {
    initQuick(); initConverter(); initTransfer(); initVideo(); initQuota();
  });
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = { UNITS, toBytes, fromBytes, transferSeconds, streamBytes, quotaHours, fmtDuration };
}
