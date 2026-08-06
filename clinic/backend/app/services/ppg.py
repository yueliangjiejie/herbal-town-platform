from math import sqrt


def analyze_ppg(samples: list[float], sampling_rate: int) -> dict:
    """Extract objective timing and waveform measurements from a PPG sample."""
    mean = sum(samples) / len(samples)
    centered = [value - mean for value in samples]
    amplitude = max(samples) - min(samples)
    variance = sum(value * value for value in centered) / len(centered)
    noise = sum(abs(centered[i] - centered[i - 1]) for i in range(1, len(centered))) / (len(centered) - 1)
    quality = round(max(0.0, min(100.0, 100 * (1 - noise / max(amplitude, 1e-9)))), 1)

    threshold = mean + amplitude * 0.2
    minimum_distance = max(3, round(sampling_rate * 60 / 220))
    peaks: list[int] = []
    for index in range(1, len(samples) - 1):
        if samples[index] <= threshold or samples[index] <= samples[index - 1] or samples[index] < samples[index + 1]:
            continue
        if not peaks or index - peaks[-1] >= minimum_distance:
            peaks.append(index)
        elif samples[index] > samples[peaks[-1]]:
            peaks[-1] = index

    intervals = [(peaks[i] - peaks[i - 1]) / sampling_rate for i in range(1, len(peaks))]
    heart_rate = None
    rr_cv = None
    rhythm = "insufficient_signal"
    if intervals:
        average_rr = sum(intervals) / len(intervals)
        candidate_rate = round(60 / average_rr) if average_rr else 0
        if 30 <= candidate_rate <= 220:
            heart_rate = candidate_rate
            if len(intervals) >= 3:
                rr_std = sqrt(sum((value - average_rr) ** 2 for value in intervals) / len(intervals))
                rr_cv = round(rr_std / average_rr, 4)
                rhythm = "irregular" if rr_cv > 0.15 else "variable" if rr_cv > 0.08 else "regular"
            else:
                rhythm = "limited_intervals"

    warnings = []
    duration = round(len(samples) / sampling_rate, 2)
    if duration < 8:
        warnings.append("建议采集至少 8 秒以提高稳定性。")
    if quality < 45:
        warnings.append("信号噪声较高，请保持手指稳定并避免环境光变化。")
    if heart_rate is None:
        warnings.append("未检出可靠心率，不输出推测值。")

    return {
        "sample_count": len(samples),
        "sampling_rate": sampling_rate,
        "duration_seconds": duration,
        "signal_quality": quality,
        "heart_rate": heart_rate,
        "peak_count": len(peaks),
        "rr_intervals_ms": [round(value * 1000, 1) for value in intervals],
        "rr_cv": rr_cv,
        "rhythm": rhythm,
        "waveform_features": {"mean": round(mean, 5), "amplitude": round(amplitude, 5), "variance": round(variance, 7)},
        "waveform": samples[::max(1, len(samples) // 200)],
        "warnings": warnings,
        "notice": "PPG 仅输出心率、节律变异和波形等客观特征，不等同于中医切脉，不用于诊断。",
    }
