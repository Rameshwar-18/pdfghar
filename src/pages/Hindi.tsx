import { Link } from "react-router-dom";
import { Header } from "@/components/Header";
import { tools } from "@/catalog";
import { hindi } from "@/hindi";

export default function Hindi() {
  return (
    <>
      <Header />
      <main lang="hi" className="max-w-5xl mx-auto px-5 py-10">
        <Link to="/" className="text-primary underline" lang="en">
          English
        </Link>
        <h1 className="mt-6 text-3xl font-bold leading-relaxed">
          PDF और फ़ोटो के मुफ़्त टूल
        </h1>
        <p className="mt-3 max-w-2xl leading-7">
          आवेदन के लिए फ़ोटो तैयार करें, प्रमाणपत्र जोड़ें या फ़ाइल का आकार घटाएँ। फ़ाइल चुनने से
          पहले देखें कि काम इसी डिवाइस पर होगा या सर्वर पर।
        </p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {Object.entries(hindi).map(([id, [title, help]]) => (
            <Link
              key={id}
              to={"/" + id + "?lang=hi"}
              className="border rounded-xl p-5 hover:border-primary flex flex-col gap-3"
            >
              <h2 className="text-xl font-semibold text-primary">{title} →</h2>
              <p className="leading-7">{help}</p>
              <span className="text-sm text-muted-foreground mt-auto">
                {tools[id].local
                  ? "इस डिवाइस पर · 50 MB"
                  : id === "compress-pdf"
                    ? "KB मोड डिवाइस पर, बाकी सर्वर पर · 25 MB"
                    : "सर्वर पर · 25 MB"}
              </span>
            </Link>
          ))}
        </div>
      </main>
    </>
  );
}
