<?php

namespace App\Controller;

use App\Entity\Payment;
use App\Entity\Booking;
use App\Entity\BookingItem;
use App\Repository\BookingRepository;
use Doctrine\ORM\EntityManagerInterface;
use Stripe\Exception\SignatureVerificationException;
use Stripe\Webhook;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use App\Service\EmailService;
use App\Service\PdfService;

class WebhookController extends AbstractController
{
    #[Route('/api/webhook/stripe', name: 'api_stripe_webhook', methods: ['POST'])]
    public function stripeWebhook(
        Request $request,
        EntityManagerInterface $em,
        EmailService $emailService,
        PdfService $pdfService
    ): Response {
        $payload = $request->getContent();
        $sigHeader = $request->headers->get('stripe-signature');
        $endpointSecret = $this->getParameter('stripe_webhook_secret');

        try {
            $event = Webhook::constructEvent($payload, $sigHeader, $endpointSecret);
        } catch (\Exception $e) {
            return new Response('Erreur', 400);
        }

        if ($event->type === 'checkout.session.completed') {
            $session = $event->data->object;

            // On vérifie qu'on a bien un type de paiement défini
            if (isset($session->metadata->type_paiement)) {

                // CAS 1 : PAIEMENT DE L'ACOMPTE (Ton code existant, inchangé)
                if ($session->metadata->type_paiement === 'nouvelle_reservation') {
                    $user = $em->getRepository(\App\Entity\User::class)->find($session->client_reference_id);

                    if ($user) {
                        $booking = new Booking();
                        $booking->setUser($user);
                        $booking->setStartDate(new \DateTime($session->metadata->start_date));
                        $booking->setEndDate(new \DateTime($session->metadata->end_date));
                        $booking->setTotalPrice((float) $session->metadata->total_price);
                        $booking->setDepositAmount((float) $session->metadata->deposit_amount);
                        $booking->setStatus('ACOMPTE_PAYE');
                        $booking->setCreatedAt(new \DateTime());

                        if (isset($session->payment_intent)) {
                            $booking->setStripePaymentIntentId($session->payment_intent);
                        }

                        if (isset($session->metadata->caution_amount)) {
                            $booking->setCautionAmount((float) $session->metadata->caution_amount);
                            $booking->setIsCautionRefunded(false);
                        }

                        $floorsNames = [];
                        $floorIds = explode(',', $session->metadata->floors);
                        foreach ($floorIds as $floorId) {
                            $floor = $em->getRepository(\App\Entity\Floor::class)->find($floorId);
                            if ($floor) {
                                $item = new BookingItem();
                                $item->setBooking($booking);
                                $item->setFloor($floor);
                                $item->setPriceAtBooking($floor->getBasePrice());
                                $em->persist($item);
                                $floorsNames[] = $floor->getName();
                            }
                        }

                        if (!empty($session->metadata->services)) {
                            $serviceIds = explode(',', $session->metadata->services);
                            foreach ($serviceIds as $serviceId) {
                                $service = $em->getRepository(\App\Entity\Service::class)->find($serviceId);
                                if ($service) $booking->addService($service);
                            }
                        }

                        $em->persist($booking);
                        $em->flush();
                        $pdfContent = $pdfService->generateContractPdf($user, $booking);
                        $emailService->sendBookingConfirmation($user, $booking, $booking->getTotalPrice(), $floorsNames, $pdfContent);
                    }
                }

                // CAS 2 : PAIEMENT DU SOLDE (Le correctif est ici)
                elseif ($session->metadata->type_paiement === 'solde') {
                    // On récupère l'ID de la réservation qu'on avait passé à Stripe
                    $bookingId = $session->client_reference_id;
                    $booking = $em->getRepository(\App\Entity\Booking::class)->find($bookingId);

                    // Si on trouve la réservation et qu'elle attendait bien son solde
                    if ($booking && $booking->getStatus() === 'ACOMPTE_PAYE') {
                        $booking->setStatus('CONFIRMEE');
                        $em->flush();
                    }
                }

            }
        }

        return new Response('Webhook handled', 200);
    }
}
