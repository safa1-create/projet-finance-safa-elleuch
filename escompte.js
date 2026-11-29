
function calculer() {

    let valeur = parseFloat(document.getElementById("valeur").value);
    let taux = parseFloat(document.getElementById("taux").value);
    let jours = parseFloat(document.getElementById("jours").value);

    if (isNaN(valeur) || isNaN(taux) || isNaN(jours) ||
        valeur <= 0 || taux < 0 || jours < 0) {
        document.getElementById("resultat").innerHTML =
            "Veuillez saisir des valeurs valides.";
        return;
    }

    let escompte = (valeur * taux * jours) / 36000;

    let valeurNette = valeur - escompte;

    document.getElementById("resultat").innerHTML =
        "Escompte : " + escompte.toFixed(3) + " TND<br>" +
        "Valeur nette : " + valeurNette.toFixed(3) + " TND";
}
