let players = [];
let currentGroups = [];

document.getElementById('excelFile')
.addEventListener('change', function (e) {

    const file = e.target.files[0];

    if (!file) return;

    const reader = new FileReader();

    reader.onload = function (evt) {

        const data = new Uint8Array(evt.target.result);

        const workbook = XLSX.read(data, {
            type: 'array'
        });

        const sheet = workbook.Sheets[
            workbook.SheetNames[0]
        ];

        const rows =
            XLSX.utils.sheet_to_json(sheet);

        players = [];

        rows.forEach(row => {

            const imie =
                row["Imie"] ||
                row["IMIE"] ||
                row["imię"] ||
                row["Imię"];

            const nazwisko =
                row["Nazwisko"] ||
                row["NAZWISKO"] ||
                row["nazwisko"];

            const klasa =
                row["Klasa"] ||
                row["KLASA"] ||
                row["klasa"];

            if (imie && nazwisko) {

                let zawodnik =
                    imie + " " + nazwisko;

                if (klasa) {
                    zawodnik +=
                        " (" + klasa + ")";
                }

                players.push(zawodnik);
            }
        });

        alert(
            "Wczytano " +
            players.length +
            " zawodników"
        );
    };

    reader.readAsArrayBuffer(file);

});

function shuffle(array) {

    for (
        let i = array.length - 1;
        i > 0;
        i--
    ) {

        const j =
            Math.floor(
                Math.random() * (i + 1)
            );

        [array[i], array[j]] =
        [array[j], array[i]];
    }
}

function generateGroups() {

    if (players.length === 0) {
        alert(
            "Najpierw wczytaj plik Excel"
        );
        return;
    }

    shuffle(players);

    const groupCount =
        parseInt(
            document.getElementById(
                "groups"
            ).value
        );

    currentGroups = [];

    for (
        let i = 0;
        i < groupCount;
        i++
    ) {
        currentGroups.push([]);
    }

    players.forEach((player, index) => {

        currentGroups[
            index % groupCount
        ].push(player);

    });

    let html = "";

    currentGroups.forEach(
        (group, index) => {

        const letter =
            String.fromCharCode(
                65 + index
            );

        html += `
        <div class="grupa">

            <h3>Grupa ${letter}</h3>

            <ol>
                ${group.map(
                    p => `<li>${p}</li>`
                ).join("")}
            </ol>

        </div>
        `;
    });

    html += `
    <div style="
        grid-column:1/-1;
        text-align:center;
        margin-top:20px;
    ">

        <button
            onclick="generatePlayoff()"
        >
            🏆 Generuj Playoff
        </button>

    </div>

    <div
        id="playoffContainer"
        style="grid-column:1/-1;"
    ></div>
    `;

    document.getElementById(
        "groupsContainer"
    ).innerHTML = html;

    const boards =
        document.getElementById(
            "boards"
        ).value;

    document.getElementById(
        "stats"
    ).innerHTML = `
        Zawodników:
        <b>${players.length}</b>
        |
        Grup:
        <b>${groupCount}</b>
        |
        Tarcz:
        <b>${boards}</b>
    `;
}

function generatePlayoff() {

    const advance =
        parseInt(
            document.getElementById(
                "advance"
            ).value
        );

    let qualified = [];

    currentGroups.forEach(
        (group, index) => {

        const letter =
            String.fromCharCode(
                65 + index
            );

        for (
            let i = 1;
            i <= advance;
            i++
        ) {

            qualified.push(
                `${i}${letter}`
            );
        }
    });

    while (
        qualified.length &
        (qualified.length - 1)
    ) {

        qualified.push(
            "WOLNY LOS"
        );
    }

    let html = `
    <div class="panel">

    <h2>
        🏆 Playoff
    </h2>
    `;

    for (
        let i = 0;
        i < qualified.length / 2;
        i++
    ) {

        const p1 =
            qualified[i];

        const p2 =
            qualified[
                qualified.length - 1 - i
            ];

        html += `
        <div class="match">

            <div>
                ${p1}
                <input
                    type="number"
                    min="0"
                    value="0">
            </div>

            <div>
                ${p2}
                <input
                    type="number"
                    min="0"
                    value="0">
            </div>

        </div>
        `;
    }

    html += `
    </div>
    `;

    document.getElementById(
        "playoffContainer"
    ).innerHTML = html;
}
