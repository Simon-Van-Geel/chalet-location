<?php

namespace App\Service;

use Dompdf\Dompdf;
use Dompdf\Options;
use Twig\Environment;

class PdfService
{
    private Environment $twig;

    // On injecte Twig pour pouvoir lire ton template HTML
    public function __construct(Environment $twig)
    {
        $this->twig = $twig;
    }

    public function generateContractPdf(\App\Entity\User $user, \App\Entity\Booking $booking): string
    {
        $pdfOptions = new Options();
        $pdfOptions->set('defaultFont', 'Arial');
        $pdfOptions->setIsRemoteEnabled(true);

        $dompdf = new Dompdf($pdfOptions);

        // On remplit ton template avec les vraies données
        $html = $this->twig->render('pdf/contrat.html.twig', [
            'user' => $user,
            'booking' => $booking
        ]);

        $dompdf->loadHtml($html);
        $dompdf->setPaper('A4', 'portrait');
        $dompdf->render();

        // Au lieu d'afficher le PDF, la fonction output() renvoie le fichier "brut"
        // prêt à être mis en pièce jointe !
        return $dompdf->output();
    }
}
