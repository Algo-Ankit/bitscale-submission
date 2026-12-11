export function fakeFetch(...responses: (object | number)[]) {
  const urls: string[] = [];
  const fetchFn = async (input: string | URL | Request) => {
    urls.push(String(input));
    const next = responses.shift();
    if (next === undefined) throw new Error("fakeFetch: no response left");
    return typeof next === "number"
      ? new Response("error", { status: next })
      : new Response(JSON.stringify(next), { status: 200 });
  };
  return { fetchFn: fetchFn as typeof fetch, urls };
}
