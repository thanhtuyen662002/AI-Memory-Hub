import { type ReactNode } from "react";
import type { Root, Element, ElementContent } from "hast";
import { nameIcon, scanTags } from "./mentions.mjs";

export type TagLabel = {tag:string; name:string; agent:string};
type Part = { text:string; marked:boolean };

function parts(text:string, profiles:TagLabel[], draft=false) {
  const list:Part[]=[];
  let pos=0;
  for(const {start,end,display} of scanTags(text,profiles).found) {
    if(start>pos) list.push({text:text.slice(pos,start),marked:false});
    list.push({text:draft ? text.slice(start,end) : "@"+display.replaceAll("_"," "),marked:true});
    pos=end;
  }
  if(pos<text.length) list.push({text:text.slice(pos),marked:false});
  return list;
}

export function AgentName({name}:{name:string}) {
  const content:ReactNode[]=[];
  let offset=0;
  for(const match of name.matchAll(nameIcon)) {
    content.push(name.slice(offset,match.index),<span className="nameIcon" key={match.index}>{match[0]}</span>);
    offset=match.index!+match[0].length;
  }
  return <>{content}{name.slice(offset)}</>;
}

export function MentionText({text, profiles, draft=false}:{text:string;profiles:TagLabel[];draft?:boolean}) {
  return <>{parts(text,profiles,draft).map(({text,marked},i)=>marked ?
    <mark key={i} className="agentTag">{draft ? text : <AgentName name={text}/>}</mark> : text)}</>;
}

// Markdown stays parsed by react-markdown. Decorate only literal text nodes,
// never URLs, code samples, or raw HTML.
export function highlightMentions(profiles:TagLabel[]) {
  return () => (tree:Root) => {
    function visit(parent:Root|Element) {
      const result:ElementContent[]=[];
      for(const child of parent.children) {
        if(child.type==="text" && child.value.includes("@")) {
          for(const {text,marked} of parts(child.value,profiles)) {
            const node={type:"text" as const,value:text};
            result.push(marked ? {type:"element",tagName:"mark",properties:{className:["agentTag"]},children:[node]} : node);
          }
        } else {
          if(child.type==="element" && !["code","pre","a","mark"].includes(child.tagName)) visit(child);
          if(child.type!=="doctype") result.push(child);
        }
      }
      parent.children=result;
    }
    visit(tree);
  };
}
