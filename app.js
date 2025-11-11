'use strict';
document.addEventListener('DOMContentLoaded', function () {
                    // ==== utils ====
                    function clamp(num, min, max){ return Math.min(Math.max(num, min), max); }
                    function fmtManYen(n){ return Math.round(n).toLocaleString() + '<span class="result-unit">万円</span>'; }
                  
                    // ==== DOM ====
                    var els = {
                      incomeRange: document.getElementById('currentIncomeRange'),
                      income:      document.getElementById('currentIncome'),
                      inflRange:   document.getElementById('inflationRateRange'),
                      infl:        document.getElementById('inflationRate'),
                      growthRange: document.getElementById('incomeGrowthRange'),
                      growth:      document.getElementById('incomeGrowth'),
                      yearsRange:  document.getElementById('yearsRange'),
                      years:       document.getElementById('years'),
                      raise: document.getElementById('raiseYen'),
                      btn: document.getElementById('calculateBtn'),
                      results: document.getElementById('results'),
                      need: document.getElementById('requiredIncome'),
                      proj: document.getElementById('expectedIncome'),
                      gap:  document.getElementById('gap'),
                      gapCard: document.getElementById('gapCard'),
                      hint: document.getElementById('breakEvenHint'),
                      canvas: document.getElementById('incomeChart')
                    };
                  
                    var chart = null;
                  // ==== 昇給額（円）→年収伸び率（%）自動変換 ====
                  if (els.raise) {
                    els.raise.addEventListener('input', function () {
                      const income  = parseFloat(els.income.value) || 0;   // 万円
                      const raiseMn = parseFloat(els.raise.value)  || 0;   // 万円（年昇給）
                      if (income > 0) {
                
                       let percent = (raiseMn / income) * 100;
                       percent = Math.max(0, Math.min(percent, 10));      // 0〜10%に制限（UIに合わせる）
                       els.growth.value = percent.toFixed(2);
                       if (els.growthRange) els.growthRange.value = percent.toFixed(2); // スライダーも同期
                       // 入力したら即反映させたいなら:
                       // calcAndRender();
                      }
                    });
                  }
                    // range <-> number 同期
                    function bindPair(rangeEl, numEl, cfg){
                      if(!rangeEl || !numEl) return;
                      if (cfg && 'min' in cfg){ rangeEl.min = numEl.min = String(cfg.min); }
                      if (cfg && 'max' in cfg){ rangeEl.max = numEl.max = String(cfg.max); }
                      if (cfg && 'step' in cfg){ rangeEl.step = numEl.step = String(cfg.step); }
                  
                      rangeEl.addEventListener('input', function(){ numEl.value = rangeEl.value; });
                      numEl.addEventListener('input', function(){
                        var v = Number(numEl.value);
                        var c = clamp(isNaN(v)? Number(rangeEl.value): v, Number(rangeEl.min), Number(rangeEl.max));
                        numEl.value = c; rangeEl.value = c;
                      });
                    }
                    bindPair(els.incomeRange, els.income, {min:0, max:2000, step:10});
                    bindPair(els.inflRange,   els.infl,   {min:0, max:10,   step:0.1});
                    bindPair(els.growthRange, els.growth, {min:0, max:10,   step:0.1});
                    bindPair(els.yearsRange,  els.years,  {min:1, max:30,   step:1});
                  
                    // ==== main ====
                    function calcAndRender(){
                      var income = Math.max(0, Number(els.income.value) || 0); // 万円
                      var infl   = Math.max(0, Number(els.infl.value)   || 0) / 100;
                      var grow   = Math.max(0, Number(els.growth.value) || 0) / 100;
                      var years  = clamp(Math.floor(Number(els.years.value) || 1), 1, 30);
                  
                      var need = income * Math.pow(1 + infl, years);
                      var proj = income * Math.pow(1 + grow, years);
                      var gap  = proj - need;
                  
                      els.need.innerHTML = fmtManYen(need);
                      els.proj.innerHTML = fmtManYen(proj);
                      els.gap.innerHTML  = (gap >= 0 ? '+' : '') + Math.round(Math.abs(gap)).toLocaleString() + '<span class="result-unit">万円</span>';
                  
                      els.gapCard.classList.remove('warning','success');
                      els.gapCard.classList.add(gap < 0 ? 'warning' : 'success');
                  
                      // 年次データ
                      var labels=[], needArr=[], projArr=[];
                      for(var i=0;i<=years;i++){
                        labels.push(i + '年後');
                        needArr.push(income * Math.pow(1 + infl, i));
                        projArr.push(income * Math.pow(1 + grow, i));
                      }
                  
                      // 不足開始の年
                      var crossIndex = null;
                      for(var j=0;j<=years;j++){ if(needArr[j] > projArr[j]){ crossIndex = j; break; } }
                      if (crossIndex === null) {
                        els.hint.textContent = '※ 期間内は不足エリアに入りません（余裕あり）';
                      } else if (crossIndex === 0) {
                        els.hint.textContent = '※ 現在から不足（必要年収が予想年収を上回っています）';
                      } else {
                        els.hint.textContent = '※ おおよそ「' + crossIndex + '年後」から不足ゾーンに入ります';
                      }
                  
                      // 不足年は必要年収の点を赤＆大きめ
                      var pointColorsNeed = needArr.map(function(v,idx){ return v>projArr[idx] ? '#e11d48' : '#f56565'; });
                      var pointRadiusNeed = needArr.map(function(v,idx){ return v>projArr[idx] ? 4 : 3; });
                  
                      // 背景赤ゾーン
                      var backgroundZonePlugin = {
                        id: 'backgroundZonePlugin',
                        beforeDatasetsDraw: function(chartInstance){
                          if (crossIndex === null) return;
                          var obj = chartInstance || {};
                          var ctx = obj.ctx, area = obj.chartArea, scales = obj.scales;
                          if (!ctx || !area || !scales || !scales.x) return;
                  
                          var left = area.left, right = area.right, top = area.top, bottom = area.bottom;
                          var xScale = scales.x;
                          var safeIndex = Math.max(0, Math.min(labels.length - 1, crossIndex));
                          var xStart = xScale.getPixelForValue(safeIndex);
                          if (!isFinite(xStart)) return;
                  
                          ctx.save();
                          ctx.fillStyle = 'rgba(225, 29, 72, 0.08)';
                          ctx.fillRect(xStart, top, right - xStart, bottom - top);
                          ctx.restore();
                        }
                      };
                  
                      if (chart) { chart.destroy(); chart = null; }
                      var ctx2d = els.canvas.getContext('2d');
                      chart = new Chart(ctx2d, {
                        type: 'line',
                        data: {
                          labels: labels,
                          datasets: [
                            {
                              label: '必要年収',
                              data: needArr,
                              borderColor: '#f56565',
                              backgroundColor: 'rgba(245,101,101,0.12)',
                              tension: 0.4,
                              fill: true,
                              pointBackgroundColor: pointColorsNeed,
                              pointRadius: pointRadiusNeed
                            },
                            {
                              label: '予想年収',
                              data: projArr,
                              borderColor: '#48bb78',
                              backgroundColor: 'rgba(72,187,120,0.10)',
                              tension: 0.4,
                              fill: true,
                              pointRadius: 3
                            }
                          ]
                        },
                        options: {
                          responsive: true,
                          maintainAspectRatio: true,
                          plugins: {
                            legend: {
                              position: 'top',
                              labels: { font: { size: 14 } }
                            },
                            tooltip: {
                              callbacks: {
                                label: function(ctx){
                                  var y = (typeof ctx.parsed === 'object' && typeof ctx.parsed.y === 'number') ? ctx.parsed.y : 0;
                                  return ctx.dataset.label + ': ' + Math.round(y).toLocaleString() + ' 万円';
                                }
                              }
                            }
                          },
                          scales: {
                            x: { ticks: { autoSkip: true, maxTicksLimit: 12 } },
                            y: {
                              ticks: {
                                callback: function(v){ return Math.round(Number(v)).toLocaleString() + ' 万円'; }
                              }
                            }
                          }
                        },
                        plugins: [backgroundZonePlugin]
                      });
                  
                      els.results.classList.add('show');
                    }
                  
                    // ボタン/Enterで計算
                    els.btn.addEventListener('click', calcAndRender);
                    [els.income, els.infl, els.growth, els.years,
                     els.incomeRange, els.inflRange, els.growthRange, els.yearsRange
                    ].forEach(function(el){
                      el.addEventListener('keydown', function(e){ if (e.key === 'Enter') calcAndRender(); });
                    });
                  });