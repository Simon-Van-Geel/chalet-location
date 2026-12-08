<?php

namespace App\Command;

use App\Repository\BookingRepository;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;

#[AsCommand(
    name: 'app:cancel-unpaid',
    description: 'Annule les réservations dont le solde n\'est pas payé à J-7',
)]
class CancelUnpaidCommand extends Command
{
    public function __construct(
        private EntityManagerInterface $em,
        private BookingRepository $bookingRepo,
        // Tu pourras ajouter EmailService ici plus tard pour prévenir le client !
    ) {
        parent::__construct();
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io = new SymfonyStyle($input, $output);
        $io->title('Vérification des soldes impayés...');

        // La date limite : dans 7 jours exactement
        $limitDate = new \DateTime('+7 days');

        // On cherche toutes les réservations qui n'ont payé QUE l'acompte
        $bookings = $this->bookingRepo->findBy(['status' => 'ACOMPTE_PAYE']);
        $count = 0;

        foreach ($bookings as $booking) {
            // Si la date de début est inférieure ou égale à dans 7 jours, c'est trop tard !
            if ($booking->getStartDate() <= $limitDate) {
                $booking->setStatus('ANNULEE'); // On change le statut
                $count++;

                $io->text('Réservation ID ' . $booking->getId() . ' annulée (Date: ' . $booking->getStartDate()->format('d/m/Y') . ').');

                // Idéalement, ici tu mets : $this->emailService->sendCancellationEmail($booking->getUser());
            }
        }

        $this->em->flush(); // On sauvegarde tout en base de données

        $io->success("Terminé ! $count réservation(s) annulée(s).");

        return Command::SUCCESS;
    }
}
