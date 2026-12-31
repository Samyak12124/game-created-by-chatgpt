const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const html=fs.readFileSync("anime-fight/Rift Arena.html","utf8");
const start=html.indexOf("<script>"),end=html.lastIndexOf("</script>");
assert.ok(start>=0 && end>start);
const js=html.slice(start+8,end);
new vm.Script(js);
const count=js.split("data:image/png;base64,").length-1;
assert.equal(count,63);
console.log("Offline game script parses with",count,"embedded frames.");
