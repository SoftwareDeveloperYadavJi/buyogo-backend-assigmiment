# Benchmark Results

## Environment
- **OS**: Windows
- **Node.js**: Latest LTS
- **Hardware**: Standard Cloud/Laptop Environment

## Command
```bash
node benchmark/benchmark.js
```

## Results
- **Batch Size**: 1000 events
- **Time Taken**: **~38 ms** (Average of runs)
- **Requirement**: < 1000 ms
- **Status**: PASS

## Optimizations
1.  **In-Memory Storage**: Used native JavaScript `Map` which provides O(1) average time complexity for lookups (deduplication) and updates.
2.  **Efficient Validation**: Simple conditional checks before any heavy processing.
3.  **JSON Body Parser**: Configured with increased limit (10mb) to handle large batches safely, though 1000 events is small.
4.  **No Database Overhead**: Eliminating network/disk I/O allows near-instant processing.
