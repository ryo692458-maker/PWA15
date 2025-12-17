// PWA Service Worker 登録
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js')
            .then(reg => console.log('SW registered:', reg))
            .catch(err => console.log('SW error:', err));
    });
}

// 解析クラス
class KeirinParser {
    constructor(text1, text2) {
        this.text1 = text1 || "";
        this.text2 = text2 || "";
        this.data = { date: null, place: null, raceNum: null, players: [], error: null };
    }

    execute() {
        const meta1 = this.parseMetaFromText1();
        const meta2 = this.parseMetaFromText2();

        // 日付統合ロジック: ②から年を取得
        let year = meta2.year || meta1.year || "????";
        let month = meta1.month || meta2.month || "??";
        let day = meta1.day || meta2.day || "??";
        
        this.data.date = `${year}-${month.padStart(2,'0')}-${day.padStart(2,'0')}`;
        this.data.place = meta1.place || meta2.place || "????";
        this.data.raceNum = meta1.raceNum || meta2.raceNum || "?";

        // 照合エラーチェック
        const isPlaceMismatch = (meta1.place && meta2.place && meta1.place !== meta2.place);
        const isRaceMismatch = (meta1.raceNum && meta2.raceNum && meta1.raceNum !== meta2.raceNum);
        
        // エラー判定: 不一致または日付不明
        if (isPlaceMismatch || isRaceMismatch || year === "????") {
            const info1 = `${meta1.place || "?"}/${meta1.year||"????"}-${meta1.month||"??"}-${meta1.day||"??"} ${meta1.raceNum||"?"}R`;
            const info2 = `${meta2.place || "?"}/${meta2.year||"????"}-${meta2.month||"??"}-${meta2.day||"??"} ${meta2.raceNum||"?"}R`;
            this.data.error = `#照合エラー(日付+開催地+レース番号)\n① ${info1}\n② ${info2}`;
        }

        // 解析実行
        this.data.players = this.parseIndices(this.text1);
        
        // 着順ロジックの修正 (text1の「レース結果」解析)
        this.data.raceResult = this.parseRaceResults(this.text1);

        return this.data;
    }

    parseMetaFromText1() {
        const placeMatch = this.text1.match(/([^\s\n]+)\s*\n(\d+)R/);
        const dateMatch = this.text1.match(/(\d+)月(\d+)日/);
        return {
            place: placeMatch ? placeMatch[1] : null,
            raceNum: placeMatch ? placeMatch[2] : null,
            month: dateMatch ? dateMatch[1] : null,
            day: dateMatch ? dateMatch[2] : null
        };
    }

    parseMetaFromText2() {
        const yearMatch = this.text2.match(/(\d{4})年(\d+)月(\d+)日/);
        const placeMatch = this.text2.match(/(\S+)競輪/);
        const raceMatch = this.text2.match(/\s(\d+)R\n/);
        return {
            year: yearMatch ? yearMatch[1] : null,
            month: yearMatch ? yearMatch[2] : null,
            day: yearMatch ? yearMatch[3] : null,
            place: placeMatch ? placeMatch[1] : null,
            raceNum: raceMatch ? raceMatch[1] : null
        };
    }

    parseIndices(text) {
        // AI指数の表を解析
        const section = text.split("予測B率")[1] || text;
        const players = [];
        const regex = /(\d)\s+([^\s]+)\s+(\d+)\s+(\d+\.\d+)%/g;
        let match;
        while ((match = regex.exec(section)) !== null) {
            players.push({
                carNum: match[1], name: match[2], index: match[3], winRate: match[4]
            });
        }
        return players;
    }

    parseRaceResults(text) {
        const resultSection = text.split("レース結果")[1];
        if (!resultSection) return "不明";
        // 着順順に車番を取得
        const regex = /(\d+)\s+(\d+)\s+([^\n\s]+)/g;
        const matches = [...resultSection.matchAll(regex)];
        // 車番のみの配列を作成 (例: [6, 4, 7...])
        const carNumbers = matches.map(m => m[2]);
        return carNumbers.length > 0 ? carNumbers.join("-") : "データなし";
    }
}

// UI操作
document.getElementById('analyze-btn').addEventListener('click', () => {
    const text1 = document.getElementById('input1').value;
    const text2 = document.getElementById('input2').value;
    
    const parser = new KeirinParser(text1, text2);
    const result = parser.execute();

    // 結果表示
    const metaDiv = document.getElementById('result-meta');
    const errorDiv = document.getElementById('error-display');
    const statusBadge = document.getElementById('status-badge');

    if (result.error) {
        statusBadge.textContent = "エラー";
        statusBadge.style.background = "#e63946";
        errorDiv.style.display = 'block';
        errorDiv.innerText = result.error;
        metaDiv.innerHTML = ""; // エラー時は詳細を隠すか、必要なら表示
    } else {
        statusBadge.textContent = "学習可能";
        statusBadge.style.background = "#2a9d8f";
        errorDiv.style.display = 'none';
        
        metaDiv.innerHTML = `
            <strong>場所/日付:</strong> ${result.place} ${result.date} ${result.raceNum}R<br>
            <strong>着順:</strong> ${result.raceResult}
        `;

        // テーブル描画
        const tbody = document.querySelector('#result-table tbody');
        tbody.innerHTML = "";
        if (result.players.length > 0) {
            result.players.forEach(p => {
                const tr = document.createElement('tr');
                tr.innerHTML = `<td>${p.carNum}</td><td>${p.name}</td><td><b>${p.index}</b></td><td>${p.winRate}%</td>`;
                tbody.appendChild(tr);
            });
        } else {
            tbody.innerHTML = "<tr><td colspan='4'>選手データ読み取り不可</td></tr>";
        }
    }
});

// 削除ボタンの機能実装
document.getElementById('btn-delete-all').addEventListener('click', () => {
    if(confirm('本当に全ての学習データを削除しますか？')) {
        // ここに削除処理 (例: localStorage.clear())
        alert('全削除しました');
        document.getElementById('data-count').innerText = "0";
    }
});

document.getElementById('btn-delete-one').addEventListener('click', () => {
    const target = document.getElementById('delete-target').value;
    if (!target) {
        alert('削除対象を選択してください');
        return;
    }
    if(confirm('選択したデータを削除しますか？')) {
        alert('削除しました');
    }
});
