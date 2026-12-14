import { Link } from "react-router-dom";
import { Header } from "@/components/Header";
import { guides } from "@/guides";
import { tools } from "@/catalog";

export default function Guides({ slug }: { slug?: string }) {
  const article = slug && guides[slug];
  return (
    <>
      <Header />
      <main className="max-w-3xl px-5 py-12 mx-auto space-y-8">
        <Link className="text-primary" to={article ? "/blog" : "/"}>
          ← {article ? "All guides" : "All tools"}
        </Link>
        <h1 className="font-bold text-3xl sm:text-4xl">
          {article ? article.title : "PDF Ghar guides"}
        </h1>
        {article ? (
          <>
            <p className="text-lg text-muted-foreground">
              {article.description}
            </p>
            {article.sections.map(([title, body]) => (
              <section key={title}>
                <h2 className="text-xl font-semibold mb-2">{title}</h2>
                <p className="leading-7">{body}</p>
              </section>
            ))}
            <nav className="flex gap-4 flex-wrap">
              {article.tools.map((id) => (
                <Link key={id} className="text-primary underline" to={"/" + id}>
                  {tools[id].name}
                </Link>
              ))}
            </nav>
          </>
        ) : (
          Object.entries(guides).map(([id, g]) => (
            <Link
              key={id}
              to={"/blog/" + id}
              className="block border rounded-xl p-6 hover:border-primary"
            >
              <h2 className="text-xl font-semibold mb-2 text-primary">
                {g.title}
              </h2>
              <p>{g.description}</p>
            </Link>
          ))
        )}
      </main>
    </>
  );
}
