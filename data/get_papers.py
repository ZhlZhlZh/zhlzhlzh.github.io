import requests
import json
from collections import defaultdict

def search_rl_papers(query="reinforcement learning", year="2020-", limit=10, sort="citationCount:desc"):
    """
    搜索强化学习领域的论文

    参数:
        query: 搜索关键词，默认"reinforcement learning"
        year: 年份范围，默认"2020-"表示 2020 年至今
        limit: 返回结果数量，默认 10 篇
        sort: 排序方式，默认"citationCount:desc"按引用量降序

    返回:
        论文列表
    """

    # Academic Graph API 基础 URL
    base_url = "https://api.semanticscholar.org/graph/v1"
    endpoint = f"{base_url}/paper/search/bulk"

    # 查询参数配置
    params = {
        "query": f'"{query}"',  # 精确匹配短语
        "fields": "paperId,title,abstract,year,authors,citationCount,url,venue,openAccessPdf",
        "year": year,
        "limit": limit,
        "sort": sort  # 按引用量排序
    }

    # 可选：添加 API 密钥提高速率限制（需要申请）
    api_key = "eacWmrGqmt4hmYtBWo4Y36TiheW623hk3p1sTuoL"
    headers = {"x-api-key": api_key}

    try:
        # 发送 GET 请求
        response = requests.get(endpoint, params=params, headers=headers)
        response.raise_for_status()  # 检查请求是否成功

        data = response.json()

        # 处理响应
        if "data" in data:
            papers = data["data"]
            print(f"✅ 成功获取 {len(papers)} 篇论文（总计约 {data.get('total', '未知')} 篇相关结果）\n")
            return papers
        else:
            print(f"❌ 响应格式异常：{data}")
            return []

    except requests.exceptions.RequestException as e:
        print(f"❌ 请求失败：{e}")
        return []


def extract_keywords_from_paper(paper):
    """从论文中提取关键词"""
    keywords = []

    title = paper.get('title', '') or ''
    abstract = paper.get('abstract', '') or ''
    text = (title + ' ' + abstract).lower()

    # RL 术语映射
    rl_terms = {
        'reinforcement learning': 'Reinforcement Learning',
        'deep reinforcement learning': 'Deep RL',
        'q-learning': 'Q-learning',
        'policy gradient': 'Policy Gradient',
        'actor-critic': 'Actor-Critic',
        'ppo': 'PPO',
        'proximal policy optimization': 'PPO',
        'trpo': 'TRPO',
        'sac': 'SAC',
        'ddpg': 'DDPG',
        'dqn': 'DQN',
        'deep q-network': 'DQN',
        'offline rl': 'Offline RL',
        'multi-agent': 'Multi-Agent RL',
        'imitation learning': 'Imitation Learning',
        'model-based': 'Model-Based RL',
        'transfer learning': 'Transfer Learning',
        'robotics': 'Robotics',
        'game playing': 'Game AI',
        'atari': 'Atari',
        'llm': 'LLM Alignment',
        'language model': 'Language Model RL',
        'alignment': 'Alignment',
        'rlhf': 'RLHF',
        'human feedback': 'Human Feedback',
        'world model': 'World Model',
        'diffusion': 'Diffusion Models',
        'transformer': 'Transformer',
        'monte carlo': 'Monte Carlo',
        'tree search': 'Tree Search',
        'continuous control': 'Continuous Control',
        'planning': 'Planning',
    }

    for term, keyword in rl_terms.items():
        if term in text:
            keywords.append(keyword)

    # 去重
    keywords = list(dict.fromkeys(keywords))

    if not keywords:
        keywords = ['Reinforcement Learning']

    return keywords


def convert_to_raw_format(api_papers):
    """将 API 返回的论文数据转换为 raw_papers.json 格式"""
    raw_papers = []

    for paper in api_papers:
        authors_data = paper.get('authors', [])
        authors = [a.get('name', 'Unknown') for a in authors_data] if authors_data else []
        keywords = extract_keywords_from_paper(paper)

        raw_paper = {
            "title": paper.get('title', 'No title'),
            "authors": authors,
            "year": paper.get('year', 0),
            "keywords": "; ".join(keywords),
            "abstract": paper.get('abstract', 'No abstract available') or 'No abstract available',
            "publisher": paper.get('venue', 'Unknown'),
            "references": [],
            "citation_count": paper.get('citationCount', 0),
            # 扩展字段
            "paper_id": paper.get('paperId', ''),
            "url": paper.get('url', ''),
            "pdf_url": paper.get('openAccessPdf', {}).get('url', '') if paper.get('openAccessPdf') else '',
        }

        raw_papers.append(raw_paper)

    return raw_papers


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


def display_papers(papers):
    """格式化显示论文信息"""
    for i, paper in enumerate(papers, 1):
        print(f"{'='*60}")
        print(f"📄 [{i}] {paper.get('title', 'No title')}")
        print(f"🔗 URL: {paper.get('url', 'N/A')}")
        print(f"📅 年份：{paper.get('year', 'N/A')}")
        print(f"📊 被引次数：{paper.get('citationCount', 0)}")
        print(f"🏛️ 发表 venue: {paper.get('venue', 'N/A')}")

        # 作者信息
        authors = paper.get('authors', [])
        if authors:
            author_names = [a.get('name', 'Unknown') for a in authors[:3]]  # 只显示前 3 位
            if len(authors) > 3:
                author_names.append(f"...等{len(authors)}人")
            print(f"👥 作者：{', '.join(author_names)}")

        # 摘要（截取前 200 字符）
        abstract = paper.get('abstract', 'No abstract available')
        if abstract and len(abstract) > 200:
            abstract = abstract[:200] + "..."
        print(f"📝 摘要：{abstract}")

        # PDF 链接
        pdf = paper.get('openAccessPdf')
        if pdf and pdf.get('url'):
            print(f"📥 PDF: {pdf['url']}")
        print()


def save_to_file(data, filename="rl_papers.json"):
    """保存数据到 JSON 文件"""
    with open(filename, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    print(f"💾 数据已保存到 {filename}")


# ==================== 主程序 ====================
# if __name__ == "__main__":
#     print("=" * 60)
#     print("🔍 强化学习领域论文数据采集工具")
#     print("=" * 60)
#     print()

#     # 搜索论文 - 按引用量排序
#     papers = search_rl_papers(
#         query="reinforcement learning",
#         year="2013-2026",           # 2013-2026 年
#         limit=50,                   # 获取 50 篇
#         sort="citationCount:desc"   # 按引用量降序排序
#     )

#     # 处理并保存数据
#     if papers:
#         print("🔄 正在转换数据格式...")
#         raw_papers = convert_to_raw_format(papers)
#         save_to_file(raw_papers, "raw_papers.json")
#         print(f"📋 元数据包含 {len(raw_papers)} 篇论文")

#         print("\n📊 正在生成关键词趋势数据...")
#         trend_data = process_raw_to_trends(raw_papers)
#         save_to_file(trend_data, "keyword_trends.json")
#         print(f"📈 趋势数据包含 {len(trend_data)} 条记录")

#         # 显示统计
#         print("\n📊 统计信息:")
#         keyword_total = defaultdict(int)
#         for item in trend_data:
#             keyword_total[item['keyword']] += item['paper_count']
#         top_keywords = sorted(keyword_total.items(), key=lambda x: x[1], reverse=True)[:10]
#         print("   热门关键词:")
#         for kw, count in top_keywords:
#             print(f"     • {kw}: {count} 篇")

#     print("\n✨ 完成！")
