# Local graph measurements
Ran uv run pytest -q -s tests/benchmark.py on SQLite, 20 runs per mode with the same synthetic case, single caller, including LangGraph creation but excluding event writes, model loading, queue delay and external telemetry. CPU seconds cover each set. Peak process RSS reached 188844 KiB. No branch errors occurred. Retrieval and duplicate intervals overlapped in all 20 parallel runs, zero sequential runs.

|Read workload|p50 ms|p95 ms|runs/s|CPU seconds|
|---|---:|---:|---:|---:|
|Local sequential|17.87|22.81|56.83|0.345|
|Local concurrent|14.56|16.88|69.37|0.299|
|10 ms extra per branch, sequential|70.62|80.81|13.83|0.432|
|10 ms extra per branch, concurrent|35.01|43.10|27.60|0.327|

The extra delay is simulated. These measurements do not establish production throughput or SLA behavior.
