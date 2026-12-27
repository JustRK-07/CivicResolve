"""Convert the graph's allowlisted trace and span events to OTLP/HTTP JSON."""

import json
from datetime import datetime
from uuid import UUID

import httpx


def nanos(value):
    instant = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return str(int(instant.timestamp()) * 10**9 + instant.microsecond * 1000)


def attributes(fields):
    return [
        dict(
            key=k,
            value={"boolValue": v}
            if isinstance(v, bool)
            else {"stringValue": v if isinstance(v, str) else json.dumps(v)},
        )
        for k, v in fields.items()
        if v is not None
    ]


def otlp(trace, children, *, public=False):
    trace_id = UUID(trace["id"]).hex
    parent = UUID(trace["metadata"]["run"]).hex[:16]

    def span(data, root=False):
        attrs = {
            "langfuse.observation.input": data.get("input"),
            "langfuse.observation.output": data["output"],
            "langfuse.observation.type": "retriever"
            if data["name"] == "retrieval"
            else "span",
            **{
                "langfuse.observation.metadata." + k: v
                for k, v in data["metadata"].items()
            },
        }
        if root:
            attrs["langfuse.trace.name"] = data["name"]
            attrs["langfuse.observation.metadata.source_trace"] = trace["id"]
            if public:
                attrs["langfuse.trace.public"] = True
        return dict(
            traceId=trace_id,
            spanId=parent if root else UUID(data["id"]).hex[:16],
            **({} if root else dict(parentSpanId=parent)),
            name=data["name"],
            kind=1,
            startTimeUnixNano=nanos(data["startTime"]),
            endTimeUnixNano=nanos(data["endTime"]),
            attributes=attributes(attrs),
            status=dict(code=2 if data.get("level") == "ERROR" else 1),
        )

    root = dict(
        trace,
        startTime=min(s["startTime"] for s in children),
        endTime=max(s["endTime"] for s in children),
    )
    spans = [span(root, True)] + [span(s) for s in children]
    return dict(
        resourceSpans=[
            dict(
                resource=dict(attributes=attributes({"service.name": "civicresolve"})),
                scopeSpans=[dict(scope=dict(name="civicresolve.triage"), spans=spans)],
            )
        ]
    )


async def send_otlp(host, project, secret, body):
    headers = {
        "Authorization": "Bearer " + secret,
        "langfuse-project-id": project,
        "x-langfuse-ingestion-version": "4",
    }
    async with httpx.AsyncClient(timeout=6, trust_env=False) as client:
        r = await client.post(
            host + "/api/public/otel/v1/traces", headers=headers, json=body
        )
        r.raise_for_status()
        if r.content and int(
            r.json().get("partialSuccess", {}).get("rejectedSpans", 0)
        ):
            raise ValueError("Rejected spans")
