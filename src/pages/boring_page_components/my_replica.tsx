import type { LanguageOptions } from "../../types";
import SectionHeader from "./section_heading";
import replica_data from "../../data/replica_data.json";
import HighlightComponent from "./highlihgting_component";

import { useKeenSlider } from "keen-slider/react";
import 'keen-slider/keen-slider.min.css'
import { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";

enum emotions {
  happy = 'comics/my_comic_happy.jpg',
    neutral = 'comics/my_comic_neutral.jpg',
    sad = 'comics/my_comic_sad.png',
    thinking = 'comics/my_comic_thinking.png',
    very_happy = 'comics/my_comic_very_happy.jpg'
};

const emotion_tags = /\[\s*(very[\s_-]*happy|happy|sad|neutral|thinking)\s*\]/gi;
const emotion_names = ["veryhappy", "happy", "sad", "neutral", "thinking"];

const normalize_tag = (fragment: string): string => {
  return fragment.replace(/[\s_-]/g, "").replaceAll("[", "").replaceAll("]", "").toLowerCase();
};

const emotion_value = (tag: string): emotions => {
  switch (normalize_tag(tag)) {
    case "veryhappy": return emotions.very_happy;
    case "happy": return emotions.happy;
    case "sad": return emotions.sad;
    case "thinking": return emotions.thinking;
    default: return emotions.neutral;
  }
};

const partial_tag = (fragment: string): boolean => {
  return emotion_names.some(name => name.startsWith(normalize_tag(fragment)));
};


type AnswerChunk = {
  content : string,
  emotion : emotions
};

const MyReplica = ( param : {lang : LanguageOptions, importants : string[]} )=>{

  let [ai_answer, mut_ai_answer] = useState<AnswerChunk[]>([]);
  const [display_answer, mut_display_answer] = useState(ai_answer);
  let [ comic_location, mut_comic_location ] = useState(emotions.neutral);

  const aiRef = useRef(ai_answer);
  const displayRef = useRef(display_answer);
  const slideRef = useRef(0);
  const probeRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const show_slide_emotion = useCallback((index: number): void => {
    if (displayRef.current.length === 0) {
      mut_comic_location(emotions.neutral);
      return;
    }

    const safe_index = Math.max(0, Math.min(index, displayRef.current.length - 1));
    mut_comic_location(displayRef.current[safe_index]?.emotion ?? emotions.neutral);
  }, []);

  const [ sliderRef, instanceRef ] = useKeenSlider({
    loop : true,
    slideChanged(slider) {
      const index = slider.track.details.rel;
      slideRef.current = index;
      show_slide_emotion(index);
    },
    slides : { perView : 1 }
  });

  useEffect(()=>{
    aiRef.current = ai_answer;
  }, [ai_answer]);

  useEffect(()=>{

    displayRef.current = display_answer;
    show_slide_emotion(slideRef.current);

    if(instanceRef){
      instanceRef.current?.update();
    }

  }, [display_answer, instanceRef, show_slide_emotion]);

  const fits = useCallback((text: string): boolean => {
    const probe = probeRef.current;
    if (!probe) return true;
    if (probe.clientHeight === 0) return true;
    probe.textContent = text;
    return probe.scrollHeight <= probe.clientHeight;
  }, []);

  const chunkText = useCallback((text: string): string[] => {
    const pieces: string[] = [];
    let remaining = text;

    while (remaining.length > 0) {
      if (fits(remaining)) {
        pieces.push(remaining);
        break;
      }

      let lo = 1;
      let hi = remaining.length;

      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (fits(remaining.slice(0, mid))) {
          lo = mid;
        } else {
          hi = mid - 1;
        }
      }

      let cut = lo;
      const lastSpace = remaining.lastIndexOf(" ", cut);
      if (lastSpace > 0) cut = lastSpace;
      if (cut < 1) cut = 1;

      pieces.push(remaining.slice(0, cut));
      remaining = remaining.slice(cut).replace(/^\s+/, "");
    }

    return pieces;
  }, [fits]);

  const recompute = useCallback((raw: AnswerChunk[]): void => {
    const probe = probeRef.current;
    if (!probe || probe.clientHeight === 0) return;

    const next: AnswerChunk[] = raw.flatMap(chunk => {
      return chunkText(chunk.content).map(content => {
        return { content, emotion: chunk.emotion };
      });
    });

    mut_display_answer(prev => {
      return JSON.stringify(next) === JSON.stringify(prev) ? prev : next;
    });
  }, [chunkText]);

  useLayoutEffect(()=>{
    recompute(ai_answer);
  }, [ai_answer, recompute]);

  useEffect(()=>{
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    const observer = new ResizeObserver(() => {
      recompute(aiRef.current);
    });
    observer.observe(wrapper);

    return () => observer.disconnect();
  }, [recompute]);

  const ask = async () => {
    console.log('starting');
    slideRef.current = 0;
    mut_ai_answer([]);

    const textareaElement = document.getElementById("textarea") as HTMLTextAreaElement;
    const question: string = textareaElement ? textareaElement.value : "";

    const payload = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: question, language: param.lang })
    };

    console.log(`asking '${question}' for lang ${param.lang}`);
    const responce = await fetch("https://my-page-backend-1.onrender.com/query", payload);

    if (!responce.ok) {
      mut_ai_answer([{ content: "I am sleeping apparently, try again later", emotion: emotions.neutral }]);
      return;
    }

    if (responce.body == null) {
      console.error('[ERR] responce.body is null');
      return;
    }

    try {


      const decoder = new TextDecoder("utf-8");
      let buffer = '';
      let current_emotion = emotions.neutral;

      const emit = (content: string, emotion: emotions): void => {
        if (content.length === 0) return;
        mut_ai_answer((prev: AnswerChunk[]) => {
          return [...prev, { content, emotion }];
        });
      };

      const drain = (final: boolean): void => {
        let cursor = 0;

        for (const match of buffer.matchAll(emotion_tags)) {
          const index = match.index ?? 0;
          emit(buffer.slice(cursor, index), current_emotion);
          current_emotion = emotion_value(match[0]);
          cursor = index + match[0].length;
        }
        buffer = buffer.slice(cursor);

        const open_bracket = buffer.lastIndexOf("[");
        const has_partial = open_bracket !== -1 && partial_tag(buffer.slice(open_bracket));
        const safe_end = has_partial ? open_bracket : buffer.length;

        if (safe_end > 0 && (final || safe_end >= 400)) {
          emit(buffer.slice(0, safe_end), current_emotion);
          buffer = buffer.slice(safe_end);
        }

        if (final && buffer.length > 0 && !partial_tag(buffer)) {
          emit(buffer, current_emotion);
          buffer = '';
        }
      };

      for await (const chunk of responce.body) {
        buffer += decoder.decode(chunk, { stream: true });
        drain(false);
      }

      buffer += decoder.decode();
      drain(true);

    } catch (err) {
      console.error(`[ERR] somehow the response cant be read ${err}`);
    }


    console.log('done');
  };

  let title = param.lang == "tr" ? replica_data.tr.title :
    replica_data.en.title;

  let submit_text = param.lang == "tr" ? replica_data.tr.submit_text :
    replica_data.en.submit_text;

  let textarea_text = param.lang == "tr" ? replica_data.tr.textarea_text :
    replica_data.en.textarea_text;

  let textarea_placeholder = textarea_text + " ✎";

  return (
    <div className="replica-wrapper">

    <SectionHeader title={title} />

    <div className="replica-body">

    <div className="comic-me">
    <img src={comic_location}/>
    </div>


    <div className="replica-content-wrapper">

    <div className="messaging">

    <div id="answer">

    <div className="response-section">

    <button className="prev_button" onClick={()=>{
      instanceRef.current?.prev();
    }}>&larr;</button>

    <button className="next_button" onClick={()=>{
      instanceRef.current?.next()
    }}>&rarr;</button>

    <div className="slider-wrapper" ref={wrapperRef}>
    <div ref={probeRef} className="fit-probe"></div>

    <div ref={sliderRef} className="keen-slider">

    { display_answer.map(ans =>   {

      return (
        <p className="keen-slider__slide"> <HighlightComponent  content={ans.content} important_parts={param.importants} /> </p>
      );
    }) }

    </div>
    </div>

    </div>

    </div>

    <textarea id="textarea" placeholder={textarea_placeholder} /> <button onClick={ask}>{submit_text}</button>

    </div>

    </div>

    </div>

    </div>
  );

};

export default MyReplica;
