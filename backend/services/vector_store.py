import uuid
from pinecone import Pinecone
from services.embeddings import embed_text
import os

pc = Pinecone(api_key=os.getenv("PINECONE_API_KEY"))

index_name = os.getenv("PINECONE_INDEX_NAME", "research-paper-rag")
index = pc.Index(index_name)

def add_records(records, namespace):

    texts=[r["text"] for r in records]

    embeddings=embed_text(texts)

    vectors=[]

    for i,record in enumerate(records):

        vectors.append({
            "id":str(uuid.uuid4()),
            "values":embeddings[i],
            "metadata":record
        })

    index.upsert(vectors=vectors,namespace=namespace)


def query_records(query, namespace, top_k=5, filter=None):

    q=embed_text([query])[0]

    kwargs = {
        "vector": q,
        "top_k": top_k,
        "include_metadata": True,
        "namespace": namespace
    }
    if filter:
        kwargs["filter"] = filter

    results=index.query(**kwargs)

    return [m["metadata"] for m in results["matches"]]


def delete_namespace(namespace):
    try:
        index.delete(delete_all=True, namespace=namespace)
    except Exception as e:
        print(f"Failed to delete pinecone namespace {namespace}: {e}")