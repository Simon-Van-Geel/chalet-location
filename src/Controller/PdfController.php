<?php

namespace App\Controller;

use Dompdf\Dompdf;
use Dompdf\Options;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Annotation\Route;

class PdfController extends AbstractController
{
    #[Route('/test-pdf', name: 'app_test_pdf')]
    public function genererContratPdf(): Response
    {
        // 1. Configuration de Dompdf
        $pdfOptions = new Options();
        $pdfOptions->set('defaultFont', 'Arial');
        $pdfOptions->setIsRemoteEnabled(true); // Indispensable si tu veux intégrer des images ou un logo plus tard

        $dompdf = new Dompdf($pdfOptions);

        // 2. Simulation de fausses données (pour le test visuel)
        // Plus tard, on ira chercher ton vrai $user et ta vraie $booking en base de données
        $user = [
            'lastName' => 'Ferreira',
            'firstName' => 'Ludovic',
            'email' => 'ludovic@exemple.com'
        ];

        $booking = [
            // On utilise la date d'aujourd'hui et dans 3 jours pour le test
            'startDate' => new \DateTime('2026-06-11'),
            'endDate' => new \DateTime('2026-06-14'),
            'totalPrice' => 275
        ];

        // 3. On demande à Twig de générer le code HTML avec nos données
        $html = $this->renderView('pdf/contrat.html.twig', [
            'user' => $user,
            'booking' => $booking
        ]);

        // 4. On charge le HTML dans Dompdf
        $dompdf->loadHtml($html);

        // 5. Configuration du format (A4, portrait)
        $dompdf->setPaper('A4', 'portrait');

        // 6. Rendu du fichier PDF
        $dompdf->render();

        // 7. Envoi du PDF au navigateur
        $dompdf->stream("Contrat_Chalet_Gerardmer.pdf", [
            "Attachment" => false
            // Astuce : "false" affiche le PDF directement dans le navigateur pour tes tests.
            // Quand tu passeras en production, mets "true" pour forcer le téléchargement !
        ]);
    }
}
