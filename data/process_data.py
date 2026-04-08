import json
from collections import defaultdict


def process_raw_to_trends(raw_papers):
    """将原始论文数据转换为 keyword_trends.json 格式"""
    keyword_agg = defaultdict(lambda: {'paper_count': 0, 'total_citations': 0})

    for paper in raw_papers:
        year = paper.get('year')
        citations = paper.get('citation_count', 0)
        keywords_str = paper.get('keywords', '')

        if not year or not keywords_str:
            continue

        keywords = [kw.strip() for kw in keywords_str.split(';')]

        for keyword in keywords:
            if keyword:
                key = (year, keyword)
                keyword_agg[key]['paper_count'] += 1
                keyword_agg[key]['total_citations'] += citations

    trend_data = []
    for (year, keyword), values in keyword_agg.items():
        trend_data.append({
            'year': year,
            'keyword': keyword,
            'paper_count': values['paper_count'],
            'total_citations': values['total_citations']
        })

    trend_data.sort(key=lambda x: (x['year'], x['keyword']))
    return trend_data


def save_to_file(data, filename, indent=2):
    """保存数据到 JSON 文件"""
    with open(filename, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=indent)
    print(f"💾 数据已保存到 {filename}")


# ==================== 主程序 ====================
if __name__ == "__main__":
    print("=" * 60)
    print("📊 处理强化学习论文数据")
    print("=" * 60)
    print()

    # 读取已有的 raw_papers.json
    try:
        with open("raw_papers.json", 'r', encoding='utf-8') as f:
            raw_papers = json.load(f)
        print(f"📋 已加载 {len(raw_papers)} 篇论文")
    except FileNotFoundError:
        print("❌ 未找到 raw_papers.json，请先获取数据")
        exit(1)
    except json.JSONDecodeError:
        print("❌ raw_papers.json 格式错误")
        exit(1)

    # 转换为趋势数据
    print("\n🔄 正在生成关键词趋势数据...")
    trend_data = process_raw_to_trends(raw_papers)

    # 保存
    save_to_file(trend_data, "keyword_trends.json")
    print(f"📈 趋势数据包含 {len(trend_data)} 条记录")

    # 显示统计信息
    print("\n📊 统计信息:")
    if trend_data:
        years = set(p['year'] for p in trend_data)
        keywords = set(p['keyword'] for p in trend_data)
        print(f"   - 年份范围：{min(years)} - {max(years)}")
        print(f"   - 关键词数量：{len(keywords)}")
        print(f"   - 热门关键词 (按论文数):")
        keyword_total = defaultdict(int)
        for item in trend_data:
            keyword_total[item['keyword']] += item['paper_count']
        top_keywords = sorted(keyword_total.items(), key=lambda x: x[1], reverse=True)[:15]
        for kw, count in top_keywords:
            print(f"     • {kw}: {count} 篇")

        print(f"\n   - 每年论文数量:")
        year_counts = defaultdict(int)
        for p in raw_papers:
            year_counts[p['year']] += 1
        for y in sorted(year_counts.keys()):
            print(f"     • {y}: {year_counts[y]} 篇")

    print("\n✨ 完成！")
