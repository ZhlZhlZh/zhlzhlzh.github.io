document.addEventListener('DOMContentLoaded', () => {

    // ==================== 配置 ====================
    const config = {
        margin: { top: 60, right: 240, bottom: 80, left: 80 },
        width: 1500,
        height: 800,
        topKeywords: 8,
        colors: [
            "#3B82F6", "#8B5CF6", "#10B981", "#F59E0B",
            "#EF4444", "#EC4899", "#06B6D4", "#84CC16"
        ],
        textColor: "#1f2937"
    };

    const chartWidth = config.width - config.margin.left - config.margin.right;
    const chartHeight = config.height - config.margin.top - config.margin.bottom;

    // 全局状态
    let currentView = "bar";  // "bar" 或 "line"
    let selectedKeyword = null;
    let allData = [];
    let allPapers = [];  // 所有论文数据
    let topKeywords = [];
    let allKeywords = [];  // 所有关键词列表
    let keywordTotals = new Map();
    let excludedKeywords = new Set();  // 被排除的关键词

    // 创建 SVG
    const svg = d3.select("#chart-container").append("svg")
        .attr("width", config.width)
        .attr("height", config.height)
        .append("g")
        .attr("transform", `translate(${config.margin.left},${config.margin.top})`);

    const tooltip = d3.select(".tooltip");

    // ==================== 加载数据 ====================
    Promise.all([
        d3.json("data/keyword_trends.json"),
        d3.json("data/raw_papers.json")
    ]).then(([trendsData, papersData]) => {

        // 数据预处理
        trendsData.forEach(d => {
            d.year = +d.year;
            d.paper_count = +d.paper_count;
            d.total_citations = +d.total_citations;
        });

        allData = trendsData;
        allPapers = papersData;

        // 计算每个关键词的总引用数
        keywordTotals = d3.rollup(trendsData,
            v => d3.sum(v, d => d.total_citations),
            d => d.keyword
        );

        // 获取所有关键词（按引用量排序）
        allKeywords = [...keywordTotals.entries()]
            .sort((a, b) => b[1] - a[1])
            .map(d => d[0]);

        // 初始化Top N关键词
        updateTopKeywords();

        // 初始化刷选UI
        initFilterUI();

        // 初始绘制柱状图
        drawBarChart();

        // ==================== 更新Top关键词列表 ====================
        function updateTopKeywords() {
            // 过滤掉被排除的关键词，取前N个
            topKeywords = allKeywords
                .filter(kw => !excludedKeywords.has(kw))
                .slice(0, config.topKeywords);
        }

        // ==================== 初始化刷选UI ====================
        function initFilterUI() {
            const tagsContainer = d3.select("#keyword-tags");
            const resetBtn = d3.select("#reset-filter");
            const excludeCommonBtn = d3.select("#exclude-common");
            const filterCount = d3.select("#active-filter-count");
            const searchInput = d3.select("#keyword-search");

            // 通用关键词列表（自动识别）
            const commonKeywords = new Set([
                "Reinforcement Learning",
                "Deep Reinforcement Learning",
                "Deep RL",
                "RL",
                "Machine Learning",
                "Artificial Intelligence",
                "AI"
            ]);

            // 渲染关键词标签（只显示前15个）
            function renderTags(searchQuery = "") {
                tagsContainer.selectAll("*").remove();

                // 如果有搜索查询，过滤关键词
                let filteredKeywords = allKeywords;
                if (searchQuery.trim()) {
                    const query = searchQuery.toLowerCase().trim();
                    filteredKeywords = allKeywords.filter(kw => 
                        kw.toLowerCase().includes(query)
                    );
                }

                // 只显示前15个关键词
                const displayKeywords = filteredKeywords.slice(0, 15);

                const tags = tagsContainer.selectAll(".keyword-tag")
                    .data(displayKeywords)
                    .enter()
                    .append("div")
                    .attr("class", d => `keyword-tag ${excludedKeywords.has(d) ? 'excluded' : 'available'}`)
                    .on("click", function(event, d) {
                        toggleKeyword(d);
                    });

                tags.append("span")
                    .attr("class", "tag-icon");

                tags.append("span")
                    .attr("class", "tag-text")
                    .text(d => d);

                updateFilterCount();
            }

            // 切换关键词排除状态
            function toggleKeyword(keyword) {
                if (excludedKeywords.has(keyword)) {
                    excludedKeywords.delete(keyword);
                } else {
                    excludedKeywords.add(keyword);
                }
                
                updateTopKeywords();
                renderTags(searchInput.property("value"));
                drawBarChart();
            }

            // 更新筛选计数
            function updateFilterCount() {
                const count = excludedKeywords.size;
                if (count > 0) {
                    filterCount.text(`已排除 ${count} 个`);
                } else {
                    filterCount.text("");
                }
            }

            // 重置筛选
            resetBtn.on("click", function() {
                excludedKeywords.clear();
                updateTopKeywords();
                searchInput.property("value", "");
                renderTags();
                drawBarChart();
            });

            // 一键排除通用词
            excludeCommonBtn.on("click", function() {
                let addedCount = 0;
                commonKeywords.forEach(kw => {
                    if (allKeywords.includes(kw) && !excludedKeywords.has(kw)) {
                        excludedKeywords.add(kw);
                        addedCount++;
                    }
                });
                
                if (addedCount > 0) {
                    updateTopKeywords();
                    renderTags(searchInput.property("value"));
                    drawBarChart();
                }
            });

            // 搜索功能
            let searchTimeout;
            searchInput.on("input", function() {
                clearTimeout(searchTimeout);
                const query = this.value;
                
                // 防抖：300ms后执行搜索
                searchTimeout = setTimeout(() => {
                    renderTags(query);
                }, 300);
            });

            // 初始渲染
            renderTags();
        }

        // ==================== Tooltip 辅助函数 ====================
        let tooltipTimeout = null;

        function showTooltipForBar(event, d, color) {
            clearTimeout(tooltipTimeout);
            // 兼容不同数据结构：堆叠图使用 d.value，普通柱状图使用 d.paper_count
            const papers = d.paper_count ?? d.value ?? 0;
            const citations = d.total_citations ?? 0;

            tooltip.style("visibility", "visible").style("opacity", 1)
                .html(`
                    <div style="font-weight:700; margin-bottom:8px; font-size:14px; color:${color}">${d.keyword}</div>
                    <div style="margin-bottom:6px; padding-bottom:6px; border-bottom:1px solid rgba(255,255,255,0.1);">
                        <span style="opacity:0.8;">📅 Year:</span><strong>${d.year}</strong>
                    </div>
                    <div style="margin-bottom:6px;">
                        <span style="opacity:0.8;">📄 Papers:</span><strong style="color:#10b981;">${papers}</strong>
                    </div>
                    <div style="margin-bottom:8px;">
                        <span style="opacity:0.8;">🔗 Citations:</span><strong style="color:#f59e0b;">${citations}</strong>
                    </div>
                    <div style="padding-top:6px; border-top:1px solid rgba(255,255,255,0.1);">
                        <a href="#" style="color:#60a5fa; font-weight:600; text-decoration:none;"
                           onclick="window.showPaperPanelFor('${d.keyword}'); return false;">
                            View Papers →
                        </a>
                    </div>
                `);
        }

        function hideTooltipDelayed() {
            tooltipTimeout = setTimeout(() => {
                tooltip.style("visibility", "hidden").style("opacity", 0);
            }, 500);
        }

        // Tooltip 鼠标事件 - 保持显示以便点击链接
        tooltip.on("mouseenter", function() {
            clearTimeout(tooltipTimeout);
        })
        .on("mouseleave", function() {
            hideTooltipDelayed();
        });

        // ==================== 绘制柱状图 ====================
        function drawBarChart() {
            currentView = "bar";
            selectedKeyword = null;
            
            // 清除图表区域（保留标题区域）
            svg.selectAll(".chart-content, .legend, .stats-box").remove();

            const filteredData = allData.filter(d => topKeywords.includes(d.keyword));
            const years = [...new Set(filteredData.map(d => d.year))].sort((a, b) => a - b);

            // 比例尺
            const xScale = d3.scaleBand()
                .domain(years)
                .range([0, chartWidth])
                .padding(0.3);

            const yScale = d3.scaleLinear()
                .domain([0, d3.max(filteredData, d => d.paper_count) * 1.1])
                .range([chartHeight, 0]);

            const colorScale = d3.scaleOrdinal()
                .domain(topKeywords)
                .range(config.colors);

            // 渐变定义
            const gradientDefs = svg.append("defs").attr("class", "chart-content");
            topKeywords.forEach((kw, i) => {
                const gradient = gradientDefs.append("linearGradient")
                    .attr("id", `gradient-${kw.replace(/\s+/g, '-')}`)
                    .attr("x1", "0%").attr("y1", "100%")
                    .attr("x2", "0%").attr("y2", "0%");
                gradient.append("stop").attr("offset", "0%")
                    .attr("stop-color", config.colors[i % config.colors.length])
                    .attr("stop-opacity", 0.6);
                gradient.append("stop").attr("offset", "100%")
                    .attr("stop-color", config.colors[i % config.colors.length])
                    .attr("stop-opacity", 0.9);
            });

            // 图表内容组
            const chartGroup = svg.append("g").attr("class", "chart-content");

            // 网格线
            const gridGroup = chartGroup.append("g").attr("class", "grid");
            const yTicks = 6;
            for (let i = 0; i <= yTicks; i++) {
                const y = yScale(yScale.domain()[0] * (i / yTicks));
                gridGroup.append("line")
                    .attr("x1", 0).attr("y1", y)
                    .attr("x2", chartWidth).attr("y2", y)
                    .attr("stroke", "#e2e8f0").attr("stroke-width", 1.5)
                    .attr("stroke-dasharray", "6,4")
                    .attr("opacity", 0.5);
            }

            // X 轴
            const xAxisGroup = chartGroup.append("g")
                .attr("class", "x-axis")
                .attr("transform", `translate(0, ${chartHeight})`)
                .call(d3.axisBottom(xScale).tickFormat(d => d));
            xAxisGroup.selectAll("text")
                .style("font-size", "13px").style("fill", "#1f2937")
                .style("font-weight", "500")
                .attr("text-anchor", "middle");
            xAxisGroup.selectAll("line, path").attr("stroke", "#cbd5e1").attr("stroke-width", 1.5);

            // Y 轴
            const yAxisGroup = chartGroup.append("g")
                .attr("class", "y-axis")
                .call(d3.axisLeft(yScale).ticks(yTicks).tickFormat(d => d3.format("~s")(d)));
            yAxisGroup.selectAll("text").style("font-size", "13px").style("fill", "#64748b").style("font-weight", "500");
            yAxisGroup.selectAll("line, path").attr("stroke", "#cbd5e1").attr("stroke-width", 1.5);

            // 轴标签
            chartGroup.append("text")
                .attr("x", chartWidth / 2).attr("y", chartHeight + 65)
                .attr("text-anchor", "middle")
                .style("font-size", "15px").style("font-weight", "700").style("fill", "#1f2937")
                .text("Year");

            chartGroup.append("text")
                .attr("transform", "rotate(-90)")
                .attr("x", -chartHeight / 2).attr("y", -60)
                .attr("text-anchor", "middle")
                .style("font-size", "15px").style("font-weight", "700").style("fill", "#1f2937")
                .text("Number of papers");

            // 按年份分组
            const dataByYear = d3.group(filteredData, d => d.year);

            // 绘制并列柱状图（优化版）
            const yearGroups = chartGroup.append("g").attr("class", "year-groups");
            const groupWidth = xScale.bandwidth();
            const barWidth = Math.max(4, (groupWidth / topKeywords.length) - 2);

            topKeywords.forEach((kw, kwIndex) => {
                const color = config.colors[kwIndex];

                yearGroups.selectAll(`.bar-${kwIndex}`)
                    .data(years.map(year => {
                        const yearData = dataByYear.get(year);
                        const item = yearData?.find(i => i.keyword === kw);
                        return {
                            keyword: kw,
                            year,
                            paper_count: item ? item.paper_count : 0,
                            total_citations: item ? item.total_citations : 0,
                            keywordIndex: kwIndex
                        };
                    }))
                    .enter()
                    .append("rect")
                    .attr("class", `bar bar-${kwIndex}`)
                    .attr("x", d => xScale(d.year) + kwIndex * barWidth)
                    .attr("y", chartHeight)
                    .attr("width", barWidth)
                    .attr("height", 0)
                    .attr("fill", color)
                    .attr("rx", 3)
                    .attr("ry", 3)
                    .style("cursor", "pointer")
                    .style("opacity", 0.9)
                    .style("filter", "drop-shadow(0 2px 4px rgba(0,0,0,0.1))")
                    .on("mouseover", function(event, d) {
                        d3.select(this)
                            .style("opacity", 1)
                            .style("filter", "drop-shadow(0 4px 8px rgba(0,0,0,0.2))");
                        showTooltipForBar(event, d, color);
                    })
                    .on("mousemove", function(event) {
                        // 使用 clientX/Y 直接定位，紧贴鼠标
                        const tooltipNode = tooltip.node();
                        const tw = tooltipNode ? tooltipNode.offsetWidth : 260;
                        const th = tooltipNode ? tooltipNode.offsetHeight : 150;
                        
                        // 默认偏移量：距离鼠标指针 6px
                        let left = event.clientX + 6;
                        let top = event.clientY + 6;
                        
                        // 边界检测：防止超出右侧
                        if (left + tw > window.innerWidth - 10) {
                            left = event.clientX - tw - 6;
                        }
                        // 边界检测：防止超出底部
                        if (top + th > window.innerHeight - 10) {
                            top = event.clientY - th - 6;
                        }
                        if (top < 10) top = 10;
                        
                        tooltip
                            .style("left", left + "px")
                            .style("top", top + "px");
                    })
                    .on("mouseout", function() {
                        d3.select(this)
                            .style("opacity", 0.9)
                            .style("filter", "drop-shadow(0 2px 4px rgba(0,0,0,0.1))");
                        hideTooltipDelayed();
                    })
                    .on("click", function(event, d) {
                        event.stopPropagation();
                        tooltip.style("visibility", "hidden").style("opacity", 0);
                        drawLineChart(d.keyword);
                    })
                    .transition().duration(800).delay((d, i) => i * 10)
                    .attr("y", d => yScale(d.paper_count))
                    .attr("height", d => chartHeight - yScale(d.paper_count));
            });

            // 图例和统计信息 - 优化排版
            const legendStartY = 10;
            const legendHeight = topKeywords.length * 36 + 40;
            const gap = 20; // 图例和统计框之间的间距
            
            // 计算统计数据
            const totalPapers = d3.sum(filteredData, d => d.paper_count);
            const totalCitations = d3.sum(filteredData, d => d.total_citations);
            
            drawLegend(chartGroup, chartWidth - 20, legendStartY);
            drawStatsBox(chartGroup, chartWidth - 20, legendStartY + legendHeight + gap, totalPapers, totalCitations);
        }

        // ==================== 绘制折线图 ====================
        function drawLineChart(keyword) {
            currentView = "line";
            selectedKeyword = keyword;

            // 清除图表区域
            svg.selectAll(".chart-content, .legend, .stats-box").remove();

            // 过滤该关键词的数据
            const keywordData = allData.filter(d => d.keyword === keyword)
                .sort((a, b) => a.year - b.year);
            
            const years = keywordData.map(d => d.year);

            // 比例尺
            const xScale = d3.scaleLinear()
                .domain(d3.extent(years))
                .range([0, chartWidth]);

            const yScale = d3.scaleLinear()
                .domain([0, d3.max(keywordData, d => d.paper_count) * 1.1])
                .range([chartHeight, 0]);

            const color = config.colors[topKeywords.indexOf(keyword)] || "#6366f1";

            // 图表内容组
            const chartGroup = svg.append("g").attr("class", "chart-content");

            // 网格线
            const gridGroup = chartGroup.append("g").attr("class", "grid");
            const yTicks = 6;
            for (let i = 0; i <= yTicks; i++) {
                const y = yScale(yScale.domain()[0] * (i / yTicks));
                gridGroup.append("line")
                    .attr("x1", 0).attr("y1", y)
                    .attr("x2", chartWidth).attr("y2", y)
                    .attr("stroke", "#e2e8f0").attr("stroke-width", 1.5)
                    .attr("stroke-dasharray", "6,4")
                    .attr("opacity", 0.5);
            }

            // X 轴
            const xAxisGroup = chartGroup.append("g")
                .attr("class", "x-axis")
                .attr("transform", `translate(0, ${chartHeight})`)
                .call(d3.axisBottom(xScale).ticks(years.length).tickFormat(d => d));
            xAxisGroup.selectAll("text")
                .style("font-size", "13px").style("fill", "#64748b")
                .style("font-weight", "500");
            xAxisGroup.selectAll("line, path").attr("stroke", "#cbd5e1").attr("stroke-width", 1.5);

            // Y 轴
            const yAxisGroup = chartGroup.append("g")
                .attr("class", "y-axis")
                .call(d3.axisLeft(yScale).ticks(yTicks).tickFormat(d => d3.format("~s")(d)));
            yAxisGroup.selectAll("text")
                .style("font-size", "13px").style("fill", "#64748b")
                .style("font-weight", "500");
            yAxisGroup.selectAll("line, path").attr("stroke", "#cbd5e1").attr("stroke-width", 1.5);

            // 轴标签
            chartGroup.append("text")
                .attr("x", chartWidth / 2).attr("y", chartHeight + 65)
                .attr("text-anchor", "middle")
                .style("font-size", "15px").style("font-weight", "700").style("fill", "#1f2937")
                .text("Year");

            chartGroup.append("text")
                .attr("transform", "rotate(-90)")
                .attr("x", -chartHeight / 2).attr("y", -60)
                .attr("text-anchor", "middle")
                .style("font-size", "15px").style("font-weight", "700").style("fill", "#1f2937")
                .text("Number of papers");

            // 绘制面积区域
            const area = d3.area()
                .x(d => xScale(d.year))
                .y0(chartHeight)
                .y1(d => yScale(d.paper_count))
                .curve(d3.curveMonotoneX);

            const gradientId = `area-gradient-${keyword.replace(/\s+/g, '-')}`;
            const gradientDef = svg.select("defs").empty() ? svg.append("defs") : svg.select("defs");
            
            // 检查渐变是否已存在
            if (gradientDef.select(`#${gradientId}`).empty()) {
                const gradient = gradientDef.append("linearGradient")
                    .attr("id", gradientId)
                    .attr("x1", "0%").attr("y1", "0%")
                    .attr("x2", "0%").attr("y2", "100%");
                gradient.append("stop")
                    .attr("offset", "0%")
                    .attr("stop-color", color)
                    .attr("stop-opacity", 0.4);
                gradient.append("stop")
                    .attr("offset", "100%")
                    .attr("stop-color", color)
                    .attr("stop-opacity", 0.05);
            }

            chartGroup.append("path")
                .datum(keywordData)
                .attr("fill", `url(#${gradientId})`)
                .attr("d", area)
                .style("opacity", 0)
                .transition().duration(1000)
                .style("opacity", 1);

            // 绘制折线
            const line = d3.line()
                .x(d => xScale(d.year))
                .y(d => yScale(d.paper_count))
                .curve(d3.curveMonotoneX);

            chartGroup.append("path")
                .datum(keywordData)
                .attr("fill", "none")
                .attr("stroke", color)
                .attr("stroke-width", 4)
                .attr("d", line)
                .style("filter", "drop-shadow(0 2px 6px rgba(0,0,0,0.15))")
                .style("opacity", 0)
                .transition().duration(1000)
                .style("opacity", 1);

            // 绘制数据点
            chartGroup.selectAll(".dot")
                .data(keywordData)
                .enter()
                .append("circle")
                .attr("class", "dot")
                .attr("cx", d => xScale(d.year))
                .attr("cy", d => yScale(d.paper_count))
                .attr("r", 0)
                .attr("fill", "#ffffff")
                .attr("stroke", color)
                .attr("stroke-width", 3)
                .style("cursor", "pointer")
                .style("filter", "drop-shadow(0 2px 4px rgba(0,0,0,0.15))")
                .on("mouseover", function(event, d) {
                    d3.select(this)
                        .attr("r", 9)
                        .attr("stroke-width", 4)
                        .style("filter", "drop-shadow(0 4px 8px rgba(0,0,0,0.25))");
                    showTooltipForBar(event, { keyword, year: d.year, paper_count: d.paper_count, total_citations: d.total_citations }, color);
                })
                .on("mousemove", function(event) {
                    // 使用 clientX/Y 直接定位，紧贴鼠标指针
                    const tooltipNode = tooltip.node();
                    const tooltipWidth = tooltipNode ? tooltipNode.offsetWidth : 260;
                    const tooltipHeight = tooltipNode ? tooltipNode.offsetHeight : 150;
                    
                    // 默认偏移量：距离鼠标指针 6px
                    let left = event.clientX + 6;
                    let top = event.clientY + 6;
                    
                    // 防止 tooltip 超出右侧屏幕
                    if (left + tooltipWidth > window.innerWidth - 10) {
                        left = event.clientX - tooltipWidth - 6;
                    }
                    // 防止 tooltip 超出底部屏幕
                    if (top + tooltipHeight > window.innerHeight - 10) {
                        top = event.clientY - tooltipHeight - 6;
                    }
                    // 防止 tooltip 超出顶部
                    if (top < 10) top = 10;
                    
                    tooltip
                        .style("left", left + "px")
                        .style("top", top + "px");
                })
                .on("mouseout", function() {
                    d3.select(this)
                        .attr("r", 7)
                        .attr("stroke-width", 3)
                        .style("filter", "drop-shadow(0 2px 4px rgba(0,0,0,0.15))");
                    hideTooltipDelayed();
                })
                .transition().delay((d, i) => i * 100).duration(500)
                .attr("r", 7);

            // 返回按钮 - 优化排版：放在右上角，与图表顶部对齐
            const backBtn = chartGroup.append("g")
                .attr("class", "back-btn")
                .attr("transform", `translate(${chartWidth - 160}, 0)`)
                .style("cursor", "pointer");

            backBtn.append("rect")
                .attr("x", 0).attr("y", 0)
                .attr("width", 140).attr("height", 36)
                .attr("rx", 8)
                .attr("fill", color)
                .style("filter", "drop-shadow(0 4px 8px rgba(0,0,0,0.2))")
                .style("opacity", 0.95);

            backBtn.append("text")
                .attr("x", 70).attr("y", 23)
                .attr("text-anchor", "middle")
                .style("font-size", "13px")
                .style("font-weight", "700")
                .style("fill", "#fff")
                .text("← 返回总览");

            backBtn.on("mouseover", function() {
                d3.select(this).select("rect")
                    .style("opacity", 1)
                    .style("filter", "drop-shadow(0 6px 12px rgba(0,0,0,0.3))");
            })
            .on("mouseout", function() {
                d3.select(this).select("rect")
                    .style("opacity", 0.95)
                    .style("filter", "drop-shadow(0 4px 8px rgba(0,0,0,0.2))");
            })
            .on("click", drawBarChart);

            // 标题更新
            svg.select(".main-title text").remove();
            svg.select(".main-title").append("text")
                .attr("x", 0).attr("y", -20)
                .style("font-size", "20px").style("font-weight", "700").style("fill", "#ffffff")
                .text(`${keyword} 趋势分析`);

            // 图例（简化版）- 优化排版：放在返回按钮下方
            const legendGroup = svg.append("g")
                .attr("class", "legend")
                .attr("transform", `translate(${chartWidth - 20},60)`);

            // 背景框
            legendGroup.append("rect")
                .attr("x", -8).attr("y", -18)
                .attr("width", 200).attr("height", 70)
                .attr("rx", 8)
                .attr("fill", "#f8fafc")
                .attr("stroke", "#e2e8f0")
                .attr("stroke-width", 1.5)
                .style("opacity", 0.9);

            legendGroup.append("rect")
                .attr("width", 22).attr("height", 22).attr("rx", 5)
                .attr("fill", color)
                .style("filter", "drop-shadow(0 2px 3px rgba(0,0,0,0.15))");

            legendGroup.append("text")
                .attr("x", 32).attr("y", 10)
                .style("font-size", "14px").style("font-weight", "700").style("fill", "#1f2937")
                .text(keyword);

            legendGroup.append("text")
                .attr("x", 32).attr("y", 30)
                .style("font-size", "12px").style("fill", "#64748b")
                .text(`总引用：${d3.format("~s")(keywordTotals.get(keyword))}`);

            // 统计信息 - 优化排版：放在图例下方，保持适当间距
            const totalPapers = d3.sum(keywordData, d => d.paper_count);
            const totalCitations = d3.sum(keywordData, d => d.total_citations);
            const avgCitations = totalCitations / totalPapers;

            const statsBox = svg.append("g")
                .attr("class", "stats-box")
                .attr("transform", `translate(${chartWidth - 20}, 140)`);

            statsBox.append("rect")
                .attr("width", 180).attr("height", 110)
                .attr("rx", 10)
                .attr("fill", "#f8fafc")
                .attr("stroke", "#e2e8f0")
                .attr("stroke-width", 2)
                .style("filter", "drop-shadow(0 4px 10px rgba(0,0,0,0.3))");

            statsBox.append("text")
                .attr("x", 12).attr("y", 28)
                .style("font-size", "13px").style("font-weight", "700").style("fill", "#1f2937")
                .text("📊 数据统计");

            statsBox.append("text")
                .attr("x", 12).attr("y", 52)
                .style("font-size", "14px").style("font-weight", "600").style("fill", "#374151")
                .text(`📄 ${d3.format("~s")(totalPapers)} 篇`);

            statsBox.append("text")
                .attr("x", 12).attr("y", 74)
                .style("font-size", "14px").style("font-weight", "600").style("fill", "#374151")
                .text(`🔗 ${d3.format("~s")(totalCitations)} 次`);

            statsBox.append("text")
                .attr("x", 12).attr("y", 96)
                .style("font-size", "12px").style("fill", "#64748b")
                .text(`篇均引用：${avgCitations.toFixed(1)}`);
        }

        // ==================== 绘制图例 ====================
        function drawLegend(container, x, y) {
            const legend = container.append("g")
                .attr("class", "legend")
                .attr("transform", `translate(${x}, ${y})`);

            // 图例标题
            legend.append("text")
                .attr("x", 0).attr("y", 0)
                .style("font-size", "15px").style("font-weight", "700").style("fill", "#030303")
                .text("Legend");

            // 背景框
            legend.append("rect")
                .attr("x", -8).attr("y", -18)
                .attr("width", 200).attr("height", topKeywords.length * 36 + 40)
                .attr("rx", 8)
                .attr("fill", "#f8fafc")
                .attr("stroke", "#e2e8f0")
                .attr("stroke-width", 1.5)
                .style("opacity", 0.9);

            topKeywords.forEach((kw, i) => {
                const g = legend.append("g")
                    .attr("transform", `translate(0, ${20 + i * 36})`)
                    .style("cursor", "pointer");

                g.append("rect")
                    .attr("width", 22).attr("height", 22).attr("rx", 5)
                    .attr("fill", config.colors[i])
                    .style("opacity", 0.85)
                    .style("filter", "drop-shadow(0 2px 3px rgba(0,0,0,0.15))");

                g.append("text")
                    .attr("x", 32).attr("y", 10)
                    .style("font-size", "13px").style("font-weight", "600").style("fill", "#000000")
                    .text(kw);

                g.append("text")
                    .attr("x", 32).attr("y", 26)
                    .style("font-size", "11px").style("fill", "#000000")
                    .text(`总引用：${d3.format("~s")(keywordTotals.get(kw))}`);

                // 点击切换折线图
                g.on("click", () => drawLineChart(kw));

                g.on("mouseover", function() {
                    d3.select(this).select("rect")
                        .style("opacity", 1)
                        .style("stroke", "#3b82f6")
                        .style("stroke-width", 2)
                        .style("filter", "drop-shadow(0 3px 6px rgba(0,0,0,0.15))");
                })
                .on("mouseout", function() {
                    d3.select(this).select("rect")
                        .style("opacity", 0.85)
                        .style("stroke", "none")
                        .style("filter", "drop-shadow(0 2px 3px rgba(0,0,0,0.15))");
                });
            });
        }

        // ==================== 绘制统计框 ====================
        function drawStatsBox(container, x, y, totalPapers, totalCitations) {
            const statsBox = container.append("g")
                .attr("class", "stats-box")
                .attr("transform", `translate(${x}, ${y})`);

            // 背景框
            statsBox.append("rect")
                .attr("width", 180).attr("height", 90)
                .attr("rx", 10)
                .attr("fill", "#f8fafc")
                .attr("stroke", "#e2e8f0")
                .attr("stroke-width", 2)
                .style("filter", "drop-shadow(0 4px 10px rgba(0,0,0,0.1))");

            // 标题
            statsBox.append("text")
                .attr("x", 12).attr("y", 28)
                .style("font-size", "13px").style("font-weight", "700").style("fill", "#1f2937")
                .text("📊 数据统计");

            // 论文数
            statsBox.append("text")
                .attr("x", 12).attr("y", 52)
                .style("font-size", "14px").style("font-weight", "600").style("fill", "#374151")
                .text(`📄 ${d3.format("~s")(totalPapers)} 篇论文`);

            // 引用数
            statsBox.append("text")
                .attr("x", 12).attr("y", 74)
                .style("font-size", "14px").style("font-weight", "600").style("fill", "#374151")
                .text(`🔗 ${d3.format("~s")(totalCitations)} 次引用`);
        }

        // ==================== 根据关键词筛选论文 ====================
        function filterPapersByKeyword(keyword) {
            return allPapers.filter(paper => {
                const keywords = paper.keywords ? paper.keywords.split(';').map(k => k.trim()) : [];
                return keywords.includes(keyword);
            });
        }

        // ==================== 显示论文列表面板 ====================
        function showPaperPanel(keyword) {
            const panel = d3.select("#paper-panel");
            const title = d3.select("#paper-panel-title");
            const list = d3.select("#paper-list");

            // 获取该关键词的论文
            const papers = filterPapersByKeyword(keyword);

            // 按引用数排序
            papers.sort((a, b) => (b.citation_count || 0) - (a.citation_count || 0));

            // 更新标题
            title.text(`${keyword} (${papers.length} papers)`);

            // 清空列表
            list.selectAll("*").remove();

            if (papers.length === 0) {
                list.append("div")
                    .attr("class", "paper-empty")
                    .text("No papers found for this keyword.");
            } else {
                // 渲染论文列表
                const paperItems = list.selectAll(".paper-item")
                    .data(papers)
                    .enter()
                    .append("div")
                    .attr("class", "paper-item");

                // 论文标题
                paperItems.append("div")
                    .attr("class", "paper-title")
                    .text(d => d.title || "Untitled");

                // 作者列表
                paperItems.append("div")
                    .attr("class", "paper-authors")
                    .text(d => {
                        if (!d.authors || d.authors.length === 0) return "Unknown authors";
                        const authorList = d.authors.slice(0, 5).join(", ");
                        return d.authors.length > 5 ? authorList + " et al." : authorList;
                    });

                // 元信息（年份、引用数）
                const meta = paperItems.append("div").attr("class", "paper-meta");

                meta.append("span")
                    .html(d => `📅 ${d.year || "N/A"}`);

                meta.append("span")
                    .html(d => `🔗 ${d.citation_count || 0} citations`);

                // 链接按钮
                paperItems.append("a")
                    .attr("class", "paper-link")
                    .attr("href", d => d.url || "#")
                    .attr("target", "_blank")
                    .attr("rel", "noopener noreferrer")
                    .html(d => d.url ? "🔗 View Paper" : "🔗 N/A");
            }

            // 显示面板
            panel.classed("open", true);
        }

        // ==================== 关闭论文列表面板 ====================
        function closePaperPanel() {
            d3.select("#paper-panel").classed("open", false);
        }

        // ==================== 绑定关闭按钮事件 ====================
        d3.select("#paper-panel-close").on("click", closePaperPanel);

        // ==================== 创建全局函数供悬浮框调用 ====================
        window.showPaperPanelFor = function(keyword) {
            showPaperPanel(keyword);
        };

    }).catch(error => {
        console.error("Error loading the data: ", error);
        d3.select("#chart-container").text("❌ 数据加载失败");
    });
});
