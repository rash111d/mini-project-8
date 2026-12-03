import { describe, it, expect } from "vitest";
import {
  MAX_PLACES, buildForecastUrl, dayScore, formatSun, haversineKm,
  initialPlaces, nextWeekend, normalizeResponse, placeKey, placesReducer,
  rankPlaces, toDays, verdict, weekendScore
} from "./weekend.js";

describe("weekend contract", () => {
  it("finds Saturday and Sunday from a weekday", () => expect(nextWeekend("2026-12-02")).toEqual(["2026-12-05","2026-12-06"]));
  it("returns today and tomorrow on Saturday", () => expect(nextWeekend("2026-12-05")).toEqual(["2026-12-05","2026-12-06"]));
  it("returns only today on Sunday", () => expect(nextWeekend("2026-12-06")).toEqual(["2026-12-06"]));
  it("builds one multi-place URL with ordered parameters", () => {
    const url = buildForecastUrl([{lat:1,lon:2},{lat:3,lon:4}], "2026-12-05", "2026-12-06");
    expect(url).toContain("latitude=1%2C3");
    expect(url).toContain("longitude=2%2C4");
    expect(url).toContain("timezone=Asia%2FAlmaty");
  });
  it("returns null when no places are supplied", () => expect(buildForecastUrl([], "a", "b")).toBeNull());
  it("normalizes a single object", () => expect(normalizeResponse({daily:{}})).toEqual([{daily:{}}]));
  it("keeps an array unchanged", () => { const a=[{},{}]; expect(normalizeResponse(a)).toBe(a); });
  it("normalizes null to an empty array", () => expect(normalizeResponse(null)).toEqual([]));
  it("maps daily arrays into requested dates", () => {
    const location={daily:{time:["2026-12-05"],temperature_2m_max:[20],precipitation_probability_max:[10],sunshine_duration:[3600],wind_speed_10m_max:[15]}};
    expect(toDays(location,["2026-12-05"])[0]).toEqual({date:"2026-12-05",tmax:20,rainProb:10,sunSec:3600,windMax:15});
  });
  it("skips dates absent from API response", () => expect(toDays({daily:{time:[]}},["2026-12-05"])).toEqual([]));
  it("scores the provided city example as 89", () => expect(dayScore({tmax:24,rainProb:20,sunSec:27000,windMax:15},"city")).toBe(89));
  it("gives zero to missing indicators", () => expect(dayScore({tmax:null,rainProb:null,sunSec:null,windMax:null},"city")).toBe(0));
  it("averages daily scores and rounds", () => expect(weekendScore([{tmax:24,rainProb:20,sunSec:27000,windMax:15},{tmax:24,rainProb:20,sunSec:27000,windMax:15}],"city")).toBe(89));
  it("returns zero for empty days", () => expect(weekendScore([],"city")).toBe(0));
  it("calculates distance in whole kilometers", () => expect(haversineKm({lat:0,lon:0},{lat:0,lon:1})).toBe(111));
  it("uses the far-trip verdict rule", () => expect(verdict(74,501)).toBe("Далеко ради такой погоды"));
  it("returns positive verdicts", () => { expect(verdict(75,100)).toBe("Едем!"); expect(verdict(50,100)).toBe("Можно"); });
  it("returns stay-home verdict", () => expect(verdict(49,100)).toBe("Лучше дома"));
  it("sorts by score, distance, then Russian name", () => expect(rankPlaces([{name:"Б",score:80,km:5},{name:"А",score:80,km:5},{name:"В",score:70,km:1}]).map(x=>x.name)).toEqual(["А","Б","В"]));
  it("formats sunshine and invalid values", () => { expect(formatSun(27000)).toBe("7 ч 30 мин"); expect(formatSun(null)).toBe("—"); });
  it("creates coordinate key to two decimals", () => expect(placeKey({lat:43.23831,lon:76.9451})).toBe("43.24,76.95"));
  it("does not add duplicate or more than ten places", () => {
    const duplicate=placesReducer(initialPlaces,{type:"ADD",place:initialPlaces.places[0]});
    expect(duplicate).toBe(initialPlaces);
    let state={home:initialPlaces.home,places:Array.from({length:MAX_PLACES},(_,i)=>({lat:i,lon:i,name:String(i)}))};
    expect(placesReducer(state,{type:"ADD",place:{lat:20,lon:20,name:"extra"}})).toBe(state);
  });
  it("removes a place and can change home", () => {
    const removed=placesReducer(initialPlaces,{type:"REMOVE",key:placeKey(initialPlaces.places[0])});
    expect(removed.places).toHaveLength(2);
    expect(placesReducer(initialPlaces,{type:"SET_HOME",place:initialPlaces.places[0]}).home).toEqual(initialPlaces.places[0]);
  });
});