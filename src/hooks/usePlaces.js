import { useEffect, useReducer } from "react";
import { initialPlaces, placesReducer } from "../lib/weekend.js";

const STORAGE_KEY = "weekend-places-v1";
function loadState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (parsed?.home && Array.isArray(parsed.places)) return parsed;
  } catch { /* используем начальные места */ }
  return initialPlaces;
}
export function usePlaces() {
  const [state, dispatch] = useReducer(placesReducer, undefined, loadState);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* storage может быть недоступен */ }
  }, [state]);
  return [state, dispatch];
}