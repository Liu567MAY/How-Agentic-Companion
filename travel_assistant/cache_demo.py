"""3.5 的小型数值对照。只计算一个注意力头，不测真实模型延迟。"""
from math import exp, isclose, sqrt

import tiktoken


def attention(query, cache):
    scores = [sum(q * k for q, k in zip(query, key)) / sqrt(len(query))
              for key, value in cache]
    peak = max(scores)
    weights = [exp(score - peak) for score in scores]
    return sum(w * value for w, (_, value) in zip(weights, cache)) / sum(weights)


def compare_kv():
    # 每个位置给定一对 (K, V)。固定新增位置的 Q、K、V，对比两种计算路径。
    prefix = [((1, 0), 2), ((0, 1), 4), ((1, 1), 6)]
    new_pair = ((2, 1), 8)
    query = (1, 2)
    full = attention(query, prefix + [new_pair])
    cache = prefix.copy()
    cache.append(new_pair)
    reused = attention(query, cache)
    stale = attention(query, cache[:-1])
    assert isclose(full, reused) and not isclose(full, stale)
    return {"full": full, "reused": reused, "missing_new_kv": stale}


def common_prefix(left, right):
    for i, (a, b) in enumerate(zip(left, right)):
        if a != b:
            return i
    return min(len(left), len(right))


def compare_prefix():
    encoding = tiktoken.get_encoding("cl100k_base")
    stable = "杭州两日游。资料仅作依据，保留返程约束。\n" * 8
    layouts = {"代号在前": "代号 {code}\n" + stable,
               "资料在前": stable + "代号 {code}\n"}
    for name, template in layouts.items():
        a, b = [encoding.encode(template.format(code=x)) for x in ("A", "B")]
        yield name, common_prefix(a, b), len(a), len(b)


if __name__ == "__main__":
    print(compare_kv())
    for name, common, first, second in compare_prefix():
        print(name, "共同前缀", common, "两次输入长度", first, second)
