import assert from "node:assert/strict";
import { edge } from "./merge-fixture.mjs";
import { convert } from "../agent/document.mjs";
const { browser,end }=await edge();
try {
  const page=await browser.newPage();
  for(const fmt of ["jpeg","webp","png"]){
    const sample=await page.evaluate(fmt=>{
      const c=document.createElement("canvas");
      c.width=3; c.height=2;
      c.getContext("2d").fillRect(0,0,3,2);
      return c.toDataURL("image/"+fmt);
    },fmt);
    const image=await convert("fake."+fmt,Buffer.from(sample.split(",")[1],"base64"));
    assert.deepEqual([image.width,image.height],[3,2]);
    console.log("PASS",fmt);
  }
} finally { await end(); }
